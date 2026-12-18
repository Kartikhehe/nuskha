import { a, defineData, type ClientSchema } from "@aws-amplify/backend";
import { api } from "../functions/resource";
const mutation = () =>
  a
    .mutation()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api));
const query = () =>
  a
    .query()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api));
const schema = a.schema({
  Recipe: a
    .model({
      owner: a.string().required(),
      title: a.string().required(),
      cookName: a.string(),
      cookRelation: a.string(),
      languages: a.string().array(),
      status: a.string(),
      failureReason: a.string(),
      videoKey: a.string(),
      durationSec: a.float(),
      heroFrameKey: a.string(),
      executionArn: a.string(),
      doc: a.json(),
      consentAt: a.datetime(),
      createdAt: a.datetime().required(),
    })
    .secondaryIndexes((i) => [
      i("owner").sortKeys(["createdAt"]).name("byOwner"),
    ])
    .authorization((allow) => [
      allow.ownerDefinedIn("owner").identityClaim("sub").to(["read"]),
    ]),
  beginUpload: mutation(),
  resumeUpload: mutation(),
  finishUpload: mutation(),
  startProcessing: mutation(),
  editRecipe: mutation(),
  createShareLink: mutation(),
  revokeShareLink: mutation(),
  removeRecipe: mutation(),
  shelf: query(),
  exportRecipe: query(),
  getProfile: query(),
  saveProfile: mutation(),
  eraseAccount: mutation(),
  openRecipe: query(),
  pipelineStatus: query(),
  getSharedRecipe: a
    .query()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.guest()])
    .handler(a.handler.function(api)),
});
export type Schema = ClientSchema<typeof schema>;
export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: "userPool" },
});
