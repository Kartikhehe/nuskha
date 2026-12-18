# Deployment controls

Cognito handles verified email codes and SRP password sign-in. The notebook API checks the verified-email claim on upload operations. Passwords require ten characters, upper and lower case, and a digit. Passwordless family sign-in is enabled without required MFA. A configured relying-party hostname enables passkey registration, listing and removal. Changing that value invalidates existing registrations. The default deployment has passkeys switched off. [Cognito authentication flows](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-authentication-flow-methods.html)

## Family media

Requests for a private notebook resolve the signed-in subject and current family document. Generated model APIs are restricted. Only the authorized backend signs the original and recipe-scoped media references. The family document is the canonical access list. Updating it avoids a window where a fan-out to many recipes has granted stale membership. Expiring invitations use a 32-byte secret and store its hash. Read-only shares expose selected images through a separate preview prefix. Existing copies downloaded by a reader cannot be recalled.

## Hosting and ingestion

The frontend is a static Amplify export. Its postbuild step externalizes inline Next.js scripts to same-origin content-hashed files before upload. This permits a production script policy of self with no inline allowance. Private S3 downloads need the AWS regional origin. A client-side upload check is advisory. The server validates container signature, object size, media duration and cooking content. Container identification checks format only. Check the release handoff for malware-scanning status.

## Cost controls

The daily limit applies transactionally when processing is admitted. The cost budget covers the AWS account. When its actual monthly threshold is exceeded the SNS budget topic triggers a Lambda that writes true to /nuskha/processing-paused. The API refreshes the parameter at least once per minute on new processing requests. Budget notifications have billing-data lag. Already-running jobs can still incur charges. After reviewing spending, the operator can set the SSM string parameter to false. Set ALERT_EMAIL at deployment and confirm the AWS subscription to receive emails. [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)

## Service permissions

| Principal                | Purpose and resource boundary                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cognito guest            | Invoke only designated public AppSync operations.                                                                                                                         |
| Cognito member           | Invoke private AppSync operations; membership and roles are checked by the notebook API.                                                                                  |
| Notebook API Lambda      | Recipe and ledger tables and their indexes, notebook bucket prefixes, scoped execution start/status, verified media signing, processing-pause read.                       |
| MediaConvert             | Read the uploaded video and write derived files in the notebook bucket.                                                                                                   |
| Kitchen worker           | Read notebook source media, write derived files and recipe status, invoke configured Bedrock model profiles, screen speech, start/get named Transcribe jobs, probe media. |
| Recipe state machine     | Invoke worker, run MediaConvert with the designated service role, publish traces.                                                                                         |
| Account erasure workflow | Invoke cleanup, then remove the associated Cognito user in this deployment’s pool.                                                                                        |
| Budget listener          | Update the processing pause parameter. Only the project's SNS topic invokes this Lambda.                                                                                  |

The infrastructure source specifies ARNs and action sets. The runtime and development dependency audit results are separate. Development advisories remain under review. Hosted CI runs after a repository is connected.

## Optional WAF

The maintainer can associate an Amplify-compatible web ACL through the Amplify Hosting firewall settings. Enable the AWS managed common and known-bad-input rule groups, add an IP rate rule at 300 requests per five-minute window, start in count mode and review legitimate upload traffic before blocking. Review the current Amplify and WAF prices before activation. No WAF is provisioned by the default stack.
