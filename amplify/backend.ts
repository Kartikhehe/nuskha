import { defineBackend } from "@aws-amplify/backend";
import {
  Stack,
  Duration,
  ArnFormat,
  aws_iam as iam,
  aws_lambda as lambda,
  aws_dynamodb as ddb,
  aws_s3 as s3,
  aws_bedrock as bedrock,
  aws_budgets as budgets,
  aws_ssm as ssm,
  aws_sns as sns,
  aws_sns_subscriptions as subscriptions,
  aws_lambda_event_sources as sources,
  aws_stepfunctions as sf,
  aws_stepfunctions_tasks as tasks,
} from "aws-cdk-lib";
import { createHash } from "node:crypto";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { api, worker } from "./functions/resource";
import { addObservability } from "./observability";
const b = defineBackend({ auth, data, storage, api, worker });
const userPool = b.auth.resources.cfnResources.cfnUserPool;
userPool.addPropertyOverride("Policies.PasswordPolicy.MinimumLength", 10);
userPool.addPropertyOverride("Policies.PasswordPolicy.RequireSymbols", false);
b.auth.resources.cfnResources.cfnUserPoolClient.addPropertyOverride(
  "PreventUserExistenceErrors",
  "ENABLED",
);
const scope = Stack.of(b.api.resources.lambda),
  pipeline = b.createStack("pipeline"),
  bucket = b.storage.resources.bucket as s3.Bucket,
  recipe = b.data.resources.tables.Recipe;
const name =
  "nuskha-pipeline-" +
  createHash("sha256").update(b.stack.stackName).digest("hex").slice(0, 12);
const arn = (service: string, resource: string, resourceName: string) =>
  scope.formatArn({
    service,
    resource,
    resourceName,
    arnFormat: ArnFormat.COLON_RESOURCE_NAME,
  });
const serviceRole = new iam.Role(scope, "MediaConvertRole", {
  assumedBy: new iam.ServicePrincipal("mediaconvert.amazonaws.com"),
});
bucket.grantRead(serviceRole, "videos/*");
bucket.grantReadWrite(serviceRole, "frames/*");
const ledger = new ddb.Table(scope, "NotebookLedger", {
  partitionKey: { name: "id", type: ddb.AttributeType.STRING },
  billingMode: ddb.BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "expiresAt",
});
ledger.addGlobalSecondaryIndex({
  indexName: "byScope",
  partitionKey: { name: "scopeKey", type: ddb.AttributeType.STRING },
  sortKey: { name: "rank", type: ddb.AttributeType.STRING },
});
for (const fn of [b.api, b.worker]) {
  fn.addEnvironment("MEDIA_BUCKET", bucket.bucketName);
  fn.addEnvironment("RECIPE_TABLE", recipe.tableName);
  recipe.grantReadWriteData(fn.resources.lambda);
}
for (const fn of [b.api, b.worker]) {
  fn.addEnvironment("LEDGER_TABLE", ledger.tableName);
  ledger.grantReadWriteData(fn.resources.lambda);
}
b.api.addEnvironment("MACHINE_ARN", arn("states", "stateMachine", name));
b.api.addEnvironment("GLOBAL_DAILY_CAP", process.env.GLOBAL_DAILY_CAP ?? "60");
const add = (role: iam.IGrantable, actions: string[], resources: string[]) =>
  role.grantPrincipal.addToPrincipalPolicy(
    new iam.PolicyStatement({ actions, resources }),
  );
add(
  b.api.resources.lambda,
  ["states:StartExecution"],
  [arn("states", "stateMachine", name)],
);
add(
  b.api.resources.lambda,
  ["states:GetExecutionHistory", "states:StopExecution"],
  [arn("states", "execution", name + ":*")],
);
bucket.grantReadWrite(b.api.resources.lambda, "shared/*");
bucket.addLifecycleRule({
  id: "SharedPreviewExpiry",
  prefix: "shared/",
  expiration: Duration.days(31),
});
for (const prefix of ["videos/*", "frames/*", "transcripts/*"]) {
  bucket.grantReadWrite(b.api.resources.lambda, prefix);
  bucket.grantReadWrite(b.worker.resources.lambda, prefix);
}
add(
  b.api.resources.lambda,
  ["dynamodb:Query"],
  [
    recipe.tableArn + "/index/byOwner",
    recipe.tableArn + "/index/byFamily",
    ledger.tableArn + "/index/byScope",
  ],
);
const workerResource = b.worker.resources.lambda.node
  .defaultChild as lambda.CfnFunction;
workerResource.tracingConfig = { mode: "Active" };
add(
  b.worker.resources.lambda,
  ["xray:PutTraceSegments", "xray:PutTelemetryRecords"],
  ["*"],
);
const models =
  process.env.NOVA_MODEL_IDS ??
  "global.amazon.nova-2-lite-v1:0,us.amazon.nova-2-lite-v1:0,us.amazon.nova-pro-v1:0";
b.worker.addEnvironment("NOVA_MODEL_IDS", models);
add(
  b.worker.resources.lambda,
  ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
  models
    .split(",")
    .flatMap((m) => [
      "arn:aws:bedrock:" +
        scope.region +
        ":" +
        scope.account +
        ":inference-profile/" +
        m,
      "arn:aws:bedrock:*::foundation-model/" + m.replace(/^(global|us)\./, ""),
    ]),
);
// The notebook API answers "Ask the recipe" questions with the same models.
add(
  b.api.resources.lambda,
  ["bedrock:InvokeModel"],
  models
    .split(",")
    .flatMap((m) => [
      "arn:aws:bedrock:" +
        scope.region +
        ":" +
        scope.account +
        ":inference-profile/" +
        m,
      "arn:aws:bedrock:*::foundation-model/" + m.replace(/^(global|us)\./, ""),
    ]),
);
b.api.addEnvironment("NOVA_MODEL_IDS", models);
// Polly has no resource-level permissions for SynthesizeSpeech.
add(b.api.resources.lambda, ["polly:SynthesizeSpeech"], ["*"]);
// DetectFaces takes image bytes and has no resource-level permissions. It
// finds faces to pixelate before frames go on a public family link.
add(b.api.resources.lambda, ["rekognition:DetectFaces"], ["*"]);
add(b.worker.resources.lambda, ["mediaconvert:Probe"], ["*"]);
add(
  b.worker.resources.lambda,
  ["transcribe:StartTranscriptionJob", "transcribe:GetTranscriptionJob"],
  ["recipe-*", "answer-*"].map((resourceName) =>
    scope.formatArn({
      service: "transcribe",
      resource: "transcription-job",
      resourceName,
      arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
    }),
  ),
);
bucket.addLifecycleRule({
  id: "TranscriptExpiry",
  prefix: "transcripts/",
  expiration: Duration.days(30),
});
bucket.addLifecycleRule({
  id: "AbandonedUploads",
  abortIncompleteMultipartUploadAfter: Duration.days(1),
});
bucket.addCorsRule({
  allowedOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3100",
    process.env.APP_ORIGIN ?? "https://main.d1q286iu511dmk.amplifyapp.com",
  ],
  allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.HEAD, s3.HttpMethods.PUT],
  allowedHeaders: ["*"],
  exposedHeaders: ["ETag"],
  maxAge: 600,
});
const invoke = (id: string, op: string, resultPath: string = "$") =>
  new tasks.LambdaInvoke(pipeline, id, {
    lambdaFunction: b.worker.resources.lambda,
    payload: sf.TaskInput.fromObject({
      op,
      "id.$": "$.id",
      "attempt.$": "$.attempt",
    }),
    payloadResponseOnly: true,
    resultPath,
    retryOnServiceExceptions: true,
  });
const failed = invoke("Mark failed", "failed");
// End a failed recipe as a failed execution, so metrics and alarms see it.
failed.next(
  new sf.Fail(pipeline, "Recipe failed", {
    error: "RecipeFailed",
    cause: "A processing stage failed; the recipe is marked FAILED.",
  }),
);
const gate = invoke("Check recording", "gate"),
  parallel = new sf.Parallel(pipeline, "Listen and watch", {
    resultPath: sf.JsonPath.DISCARD,
  });
const speech = invoke("Start transcription", "transcribe", sf.JsonPath.DISCARD),
  wait = new sf.Wait(pipeline, "Wait for speech", {
    time: sf.WaitTime.duration(Duration.seconds(12)),
  }),
  poll = invoke("Check transcription", "poll", "$.speech");
const choice = new sf.Choice(pipeline, "Transcript available");
speech.next(wait).next(poll).next(choice);
choice
  .when(
    sf.Condition.stringEquals("$.speech.status", "COMPLETED"),
    new sf.Succeed(pipeline, "Transcript ready"),
  )
  .otherwise(wait);
const frames = new tasks.MediaConvertCreateJob(pipeline, "Capture cue frames", {
  integrationPattern: sf.IntegrationPattern.RUN_JOB,
  resultPath: sf.JsonPath.DISCARD,
  createJobRequest: {
    Role: serviceRole.roleArn,
    Settings: {
      TimecodeConfig: { Source: "ZEROBASED" },
      Inputs: [{ "FileInput.$": "$.source", TimecodeSource: "ZEROBASED" }],
      OutputGroups: [
        {
          Name: "Notebook assets",
          OutputGroupSettings: {
            Type: "FILE_GROUP_SETTINGS",
            FileGroupSettings: { "Destination.$": "$.destination" },
          },
          Outputs: [
            {
              NameModifier: "-preview",
              ContainerSettings: { Container: "MP4" },
              VideoDescription: {
                Width: 640,
                CodecSettings: {
                  Codec: "H_264",
                  H264Settings: { RateControlMode: "QVBR", MaxBitrate: 600000 },
                },
              },
            },
            {
              NameModifier: "-frame",
              ContainerSettings: { Container: "RAW" },
              VideoDescription: {
                Width: 640,
                CodecSettings: {
                  Codec: "FRAME_CAPTURE",
                  FrameCaptureSettings: {
                    FramerateNumerator: 1,
                    FramerateDenominator: 1,
                    MaxCaptures: 900,
                    Quality: 80,
                  },
                },
              },
            },
          ],
        },
      ],
    },
  },
});
parallel.branch(speech, frames, invoke("Watch the hands", "watch"));
const measure = invoke("Measure andaaz", "measure", sf.JsonPath.DISCARD),
  publish = invoke("Publish recipe", "publish");
parallel.next(measure).next(publish);
for (const state of [gate, parallel, measure, publish])
  state.addCatch(failed, { resultPath: "$.error" });
const flow = gate.next(
  new sf.Choice(pipeline, "Cooking recording")
    .when(sf.Condition.booleanEquals("$.accepted", true), parallel)
    .otherwise(new sf.Succeed(pipeline, "Recording rejected")),
);
const machine = new sf.StateMachine(pipeline, "Pipeline", {
  stateMachineName: name,
  definitionBody: sf.DefinitionBody.fromChainable(flow),
  timeout: Duration.minutes(35),
  tracingEnabled: true,
});
serviceRole.grantPassRole(machine.role);

// The cook's voice answers: transcribe her clip, then merge it into the recipe.
const answerName = name.replace("pipeline", "answers");
const answerArn = arn("states", "stateMachine", answerName);
const answerStep = (id: string, op: string, resultPath: string) =>
  new tasks.LambdaInvoke(pipeline, id, {
    lambdaFunction: b.worker.resources.lambda,
    payload: sf.TaskInput.fromObject({ op, "answerId.$": "$.answerId" }),
    payloadResponseOnly: true,
    resultPath,
    retryOnServiceExceptions: true,
  });
const answerFailed = answerStep(
  "Mark answer failed",
  "answerFailed",
  sf.JsonPath.DISCARD,
);
answerFailed.next(new sf.Fail(pipeline, "Answer failed"));
const hear = answerStep(
    "Transcribe answer",
    "answerTranscribe",
    sf.JsonPath.DISCARD,
  ),
  listen = new sf.Wait(pipeline, "Wait for answer speech", {
    time: sf.WaitTime.duration(Duration.seconds(5)),
  }),
  heard = answerStep("Check answer transcript", "answerPoll", "$.speech"),
  file = answerStep(
    "Merge answer into recipe",
    "answerMerge",
    sf.JsonPath.DISCARD,
  );
for (const state of [hear, heard, file])
  state.addCatch(answerFailed, { resultPath: "$.error" });
hear
  .next(listen)
  .next(heard)
  .next(
    new sf.Choice(pipeline, "Answer transcript ready")
      .when(sf.Condition.stringEquals("$.speech.status", "COMPLETED"), file)
      .otherwise(listen),
  );
const answers = new sf.StateMachine(pipeline, "Answers", {
  stateMachineName: answerName,
  definitionBody: sf.DefinitionBody.fromChainable(hear),
  timeout: Duration.minutes(10),
  tracingEnabled: true,
});
b.api.addEnvironment("ANSWER_MACHINE_ARN", answerArn);
add(b.api.resources.lambda, ["states:StartExecution"], [answerArn]);

const eraseName = name.replace("pipeline", "erase");
const eraseArn = arn("states", "stateMachine", eraseName);
b.api.addEnvironment("ERASURE_ARN", eraseArn);
add(b.api.resources.lambda, ["states:StartExecution"], [eraseArn]);
add(
  b.api.resources.lambda,
  ["states:DescribeExecution"],
  [
    arn("states", "execution", eraseName + ":*"),
    arn("states", "execution", name + ":*"),
  ],
);
const initiate = new sf.Pass(pipeline, "Prepare account cleanup", {
  result: sf.Result.fromObject({ cursor: null }),
  resultPath: "$.batch",
});
const drain = new tasks.LambdaInvoke(pipeline, "Remove private account data", {
  lambdaFunction: b.api.resources.lambda,
  payloadResponseOnly: true,
  payload: sf.TaskInput.fromObject({
    task: "eraseBatch",
    "owner.$": "$.owner",
    "cursor.$": "$.batch.cursor",
  }),
  resultPath: "$.batch",
});
drain.addRetry({
  errors: ["States.ALL"],
  maxAttempts: 5,
  interval: Duration.seconds(5),
  backoffRate: 2,
});
const again = new sf.Wait(pipeline, "Wait for active recipe jobs", {
  time: sf.WaitTime.duration(Duration.seconds(12)),
});
const removeIdentity = new tasks.CallAwsService(
  pipeline,
  "Delete Cognito account",
  {
    service: "cognitoidentityprovider",
    action: "adminDeleteUser",
    parameters: {
      UserPoolId: b.auth.resources.userPool.userPoolId,
      "Username.$": "$.username",
    },
    iamResources: [b.auth.resources.userPool.userPoolArn],
    iamAction: "cognito-idp:AdminDeleteUser",
    resultPath: sf.JsonPath.DISCARD,
  },
);
removeIdentity.addRetry({
  errors: ["States.ALL"],
  maxAttempts: 4,
  interval: Duration.seconds(3),
});
const eraseFlow = initiate
  .next(drain)
  .next(
    new sf.Choice(pipeline, "Data removal complete")
      .when(sf.Condition.booleanEquals("$.batch.done", true), removeIdentity)
      .otherwise(again.next(drain)),
  );
new sf.StateMachine(pipeline, "AccountErasure", {
  stateMachineName: eraseName,
  definitionBody: sf.DefinitionBody.fromChainable(eraseFlow),
  timeout: Duration.hours(6),
});

const guardProfile = scope.formatArn({
  service: "bedrock",
  resource: "guardrail-profile",
  resourceName: "us.guardrail.v1:0",
  arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
});
const guard = new bedrock.CfnGuardrail(scope, "NotebookGuardrail", {
  name: name.replace("pipeline", "speech"),
  blockedInputMessaging: "This content could not be used.",
  blockedOutputsMessaging: "This content could not be used.",
  crossRegionConfig: { guardrailProfileArn: guardProfile },
  contentPolicyConfig: {
    contentFiltersTierConfig: { tierName: "STANDARD" },
    filtersConfig: [
      "PROMPT_ATTACK",
      "HATE",
      "INSULTS",
      "SEXUAL",
      "VIOLENCE",
    ].map((type) => ({
      type,
      inputStrength: type === "PROMPT_ATTACK" ? "HIGH" : "MEDIUM",
      outputStrength: type === "PROMPT_ATTACK" ? "NONE" : "MEDIUM",
    })),
  },
});
const version = new bedrock.CfnGuardrailVersion(scope, "SpeechPolicyV1", {
  guardrailIdentifier: guard.attrGuardrailId,
});
addObservability(b.createStack("observability"), {
  pipeline: machine,
  answers,
  worker: b.worker.resources.lambda,
  api: b.api.resources.lambda,
  guardrailId: guard.attrGuardrailId,
  guardrailVersion: version.attrVersion,
  alertEmail: process.env.ALERT_EMAIL,
});
for (const fn of [b.api, b.worker]) {
  fn.addEnvironment("GUARDRAIL_ID", guard.attrGuardrailId);
  fn.addEnvironment("GUARDRAIL_VERSION", version.attrVersion);
  add(
    fn.resources.lambda,
    ["bedrock:ApplyGuardrail"],
    [
      guard.attrGuardrailArn,
      // The US guardrail profile routes to these Regions; each needs the
      // profile ARN with this account's ID.
      ...["us-east-1", "us-east-2", "us-west-2"].map((region) =>
        scope.formatArn({
          service: "bedrock",
          region,
          resource: "guardrail-profile",
          resourceName: "us.guardrail.v1:0",
          arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
        }),
      ),
    ],
  );
}
const pause = new ssm.StringParameter(scope, "ProcessingPause", {
  parameterName: "/nuskha/processing-paused",
  stringValue: "false",
});
pause.grantRead(b.api.resources.lambda);
b.api.addEnvironment("PAUSE_PARAMETER", pause.parameterName);
const topic = new sns.Topic(scope, "BudgetAlerts");
const listener = new lambda.Function(scope, "PauseOnBudget", {
  runtime: lambda.Runtime.NODEJS_22_X,
  handler: "index.handler",
  code: lambda.Code.fromInline(
    "const {SSMClient,PutParameterCommand}=require('@aws-sdk/client-ssm');const s=new SSMClient({});exports.handler=async()=>s.send(new PutParameterCommand({Name:process.env.PARAMETER,Type:'String',Value:'true',Overwrite:true}));",
  ),
  environment: { PARAMETER: pause.parameterName },
});
pause.grantWrite(listener);
listener.addEventSource(new sources.SnsEventSource(topic));
topic.addToResourcePolicy(
  new iam.PolicyStatement({
    principals: [new iam.ServicePrincipal("budgets.amazonaws.com")],
    actions: ["SNS:Publish"],
    resources: [topic.topicArn],
    conditions: {
      StringEquals: { "aws:SourceAccount": scope.account },
      ArnLike: {
        "aws:SourceArn": "arn:aws:budgets::" + scope.account + ":budget/*",
      },
    },
  }),
);
if (process.env.ALERT_EMAIL)
  topic.addSubscription(
    new subscriptions.EmailSubscription(process.env.ALERT_EMAIL),
  );
const budget = new budgets.CfnBudget(scope, "MonthlySpend", {
  budget: {
    budgetName: name.replace("pipeline", "monthly"),
    budgetType: "COST",
    timeUnit: "MONTHLY",
    budgetLimit: { amount: 25, unit: "USD" },
    // The account is shared with unrelated workloads. Count only the
    // metered services that Nuskha's pipeline drives, so another team's
    // spend cannot pause recipe processing.
    costFilters: {
      Service: [
        "Amazon Bedrock",
        "Amazon Transcribe",
        "AWS Elemental MediaConvert",
        "Amazon Polly",
        "Amazon Rekognition",
      ],
    },
  },
  notificationsWithSubscribers: [
    {
      notification: {
        notificationType: "ACTUAL",
        comparisonOperator: "GREATER_THAN",
        threshold: 100,
        thresholdType: "PERCENTAGE",
      },
      subscribers: [{ subscriptionType: "SNS", address: topic.topicArn }],
    },
  ],
});
const topicPolicy = topic.node.tryFindChild("Policy");
if (topicPolicy) budget.node.addDependency(topicPolicy);
const rawBucket = bucket.node.defaultChild as s3.CfnBucket;
rawBucket.addPropertyOverride("PublicAccessBlockConfiguration", {
  BlockPublicAcls: true,
  BlockPublicPolicy: true,
  IgnorePublicAcls: true,
  RestrictPublicBuckets: true,
});
rawBucket.addPropertyOverride("BucketEncryption", {
  ServerSideEncryptionConfiguration: [
    {
      ServerSideEncryptionByDefault: { SSEAlgorithm: "aws:kms" },
      BucketKeyEnabled: true,
    },
  ],
});
bucket.addToResourcePolicy(
  new iam.PolicyStatement({
    effect: iam.Effect.DENY,
    principals: [new iam.AnyPrincipal()],
    actions: ["s3:*"],
    resources: [bucket.bucketArn, bucket.arnForObjects("*")],
    conditions: { Bool: { "aws:SecureTransport": "false" } },
  }),
);
(ledger.node.defaultChild as ddb.CfnTable).addPropertyOverride(
  "PointInTimeRecoverySpecification.PointInTimeRecoveryEnabled",
  true,
);
