import {
  Duration,
  Stack,
  Token,
  aws_cloudwatch as cw,
  aws_cloudwatch_actions as actions,
  aws_lambda as lambda,
  aws_sns as sns,
  aws_sns_subscriptions as subscriptions,
  aws_stepfunctions as sfn,
} from "aws-cdk-lib";
import { Construct } from "constructs";
import { createHash } from "node:crypto";

export interface ObservabilityOptions {
  pipeline: sfn.IStateMachine;
  answers?: sfn.IStateMachine;
  worker: lambda.IFunction;
  api: lambda.IFunction;
  guardrailId: string;
  guardrailVersion: string;
  alertEmail?: string;
}

const NAMESPACE = "Nuskha";
const SERVICE = "KitchenPipeline";
const FIVE_MINUTES = Duration.minutes(5);
const ONE_HOUR = Duration.hours(1);
const ONE_DAY = Duration.days(1);

function dashboardSuffix(scope: Construct) {
  let root = Stack.of(scope);
  while (root.nestedStackParent) root = root.nestedStackParent;
  const seed = Token.isUnresolved(root.stackName)
    ? root.node.path
    : root.stackName;
  return createHash("sha256").update(seed).digest("hex").slice(0, 12);
}

function stageSearch(metricName: string, statistic: string, period: Duration) {
  return new cw.SearchExpression({
    expression: `SEARCH('{${NAMESPACE},Stage,service} MetricName="${metricName}" service="${SERVICE}"', '${statistic}', ${period.toSeconds()})`,
    label: `\${PROP('Dim.Stage')} ${statistic}`,
    period,
  });
}

function executionWidgets(label: string, machine: sfn.IStateMachine) {
  const sum = { period: FIVE_MINUTES, statistic: cw.Stats.SUM };
  const succeeded = machine.metricSucceeded({ ...sum, label: "Succeeded" }),
    failed = machine.metricFailed({ ...sum, label: "Failed" }),
    timedOut = machine.metricTimedOut({ ...sum, label: "Timed out" }),
    aborted = machine.metricAborted({ ...sum, label: "Aborted" });
  const total = "(FILL(s,0)+FILL(f,0)+FILL(t,0)+FILL(a,0))";
  const successRate = new cw.MathExpression({
    expression: `IF(${total} > 0, 100 * FILL(s,0) / ${total})`,
    usingMetrics: { s: succeeded, f: failed, t: timedOut, a: aborted },
    label: "Success rate %",
    period: FIVE_MINUTES,
  });
  return [
    new cw.GraphWidget({
      title: `${label} executions`,
      left: [succeeded, failed, timedOut, aborted],
      leftYAxis: { min: 0, showUnits: false },
      stacked: true,
      width: 8,
      height: 6,
    }),
    new cw.GraphWidget({
      title: `${label} success rate`,
      left: [successRate],
      leftYAxis: { min: 0, max: 100, label: "%", showUnits: false },
      width: 8,
      height: 6,
    }),
    new cw.GraphWidget({
      title: `${label} execution duration`,
      left: [
        machine.metricTime({
          period: FIVE_MINUTES,
          statistic: cw.Stats.p(50),
          label: "p50",
        }),
        machine.metricTime({
          period: FIVE_MINUTES,
          statistic: cw.Stats.p(90),
          label: "p90",
        }),
      ],
      leftYAxis: { min: 0, label: "ms", showUnits: false },
      width: 8,
      height: 6,
    }),
  ];
}

export function addObservability(scope: Construct, opts: ObservabilityOptions) {
  const root = new Construct(scope, "Observability");
  const alarmTopic = new sns.Topic(root, "PipelineAlarms", {
    displayName: "Nuskha pipeline alarms",
  });
  if (opts.alertEmail)
    alarmTopic.addSubscription(
      new subscriptions.EmailSubscription(opts.alertEmail),
    );

  const machines: [string, sfn.IStateMachine][] = [["Pipeline", opts.pipeline]];
  if (opts.answers) machines.push(["Answers", opts.answers]);
  for (const [label, machine] of machines) {
    const alarm = machine
      .metricFailed({ period: FIVE_MINUTES, statistic: cw.Stats.SUM })
      .createAlarm(root, `${label}ExecutionFailed`, {
        alarmDescription: `${label} state machine had a failed execution in the last 5 minutes.`,
        threshold: 1,
        evaluationPeriods: 1,
        comparisonOperator:
          cw.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        treatMissingData: cw.TreatMissingData.NOT_BREACHING,
      });
    alarm.addAlarmAction(new actions.SnsAction(alarmTopic));
  }

  const recipeCost = (statistic: string, label: string, period: Duration) =>
    new cw.Metric({
      namespace: NAMESPACE,
      metricName: "RecipeCostUSD",
      dimensionsMap: { service: SERVICE },
      statistic,
      period,
      label,
    });

  const guardrailSearch = (metricName: string, label: string) =>
    new cw.SearchExpression({
      expression: `SEARCH('Namespace="AWS/Bedrock/Guardrails" MetricName="${metricName}" ${opts.guardrailId}', 'Sum', ${ONE_HOUR.toSeconds()})`,
      label,
      period: ONE_HOUR,
    });

  const lambdas: [string, lambda.IFunction][] = [
    ["worker", opts.worker],
    ["api", opts.api],
  ];

  const dashboard = new cw.Dashboard(root, "Dashboard", {
    dashboardName: `Nuskha-${dashboardSuffix(scope)}`,
    defaultInterval: Duration.days(7),
  });
  dashboard.addWidgets(
    new cw.TextWidget({
      markdown: [
        "## Nuskha kitchen pipeline",
        "Recipe executions, per-stage latency and failures from the worker's Powertools metrics (`Nuskha` namespace), cost per recipe, and Bedrock Guardrail interventions on speech. " +
          `Guardrail \`${opts.guardrailId}\` version ${opts.guardrailVersion}; failed executions alarm to the PipelineAlarms topic.`,
      ].join("\n\n"),
      width: 24,
      height: 3,
    }),
  );
  for (const [label, machine] of machines)
    dashboard.addWidgets(...executionWidgets(label, machine));
  dashboard.addWidgets(
    new cw.GraphWidget({
      title: "Stage duration p50",
      left: [stageSearch("StageDuration", "p50", FIVE_MINUTES)],
      leftYAxis: { min: 0, label: "ms", showUnits: false },
      width: 12,
      height: 6,
    }),
    new cw.GraphWidget({
      title: "Stage duration p90",
      left: [stageSearch("StageDuration", "p90", FIVE_MINUTES)],
      leftYAxis: { min: 0, label: "ms", showUnits: false },
      width: 12,
      height: 6,
    }),
  );
  dashboard.addWidgets(
    new cw.GraphWidget({
      title: "Failures by stage",
      left: [stageSearch("StageErrors", "Sum", ONE_HOUR)],
      leftYAxis: { min: 0, showUnits: false },
      view: cw.GraphWidgetView.BAR,
      width: 12,
      height: 6,
    }),
    new cw.GraphWidget({
      title: "Cost per recipe (USD, daily)",
      left: [recipeCost(cw.Stats.AVERAGE, "Average per recipe", ONE_DAY)],
      right: [recipeCost(cw.Stats.SUM, "Total per day", ONE_DAY)],
      leftYAxis: { min: 0, label: "USD", showUnits: false },
      rightYAxis: { min: 0, label: "USD", showUnits: false },
      width: 12,
      height: 6,
    }),
  );
  dashboard.addWidgets(
    new cw.GraphWidget({
      title: "Guardrail interventions",
      left: [guardrailSearch("InvocationsIntervened", "Intervened")],
      right: [guardrailSearch("Invocations", "Invocations")],
      leftYAxis: { min: 0, showUnits: false },
      rightYAxis: { min: 0, showUnits: false },
      width: 12,
      height: 6,
    }),
    new cw.GraphWidget({
      title: "Ignored speech segments",
      left: [
        new cw.SearchExpression({
          expression: `SEARCH('Namespace="${NAMESPACE}" MetricName="IgnoredSpeechSegments" service="${SERVICE}"', 'Sum', ${ONE_HOUR.toSeconds()})`,
          label: "Ignored",
          period: ONE_HOUR,
        }),
      ],
      leftYAxis: { min: 0, showUnits: false },
      width: 12,
      height: 6,
    }),
  );
  dashboard.addWidgets(
    new cw.GraphWidget({
      title: "Lambda errors",
      left: lambdas.map(([label, fn]) =>
        fn.metricErrors({ period: FIVE_MINUTES, label }),
      ),
      leftYAxis: { min: 0, showUnits: false },
      width: 12,
      height: 6,
    }),
    new cw.GraphWidget({
      title: "Lambda duration p90",
      left: lambdas.map(([label, fn]) =>
        fn.metricDuration({
          period: FIVE_MINUTES,
          statistic: cw.Stats.p(90),
          label,
        }),
      ),
      leftYAxis: { min: 0, label: "ms", showUnits: false },
      width: 12,
      height: 6,
    }),
  );
  return { dashboard, alarmTopic };
}
