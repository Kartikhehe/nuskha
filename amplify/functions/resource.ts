import { defineFunction } from "@aws-amplify/backend";
export const api = defineFunction({
  name: "notebook-api",
  entry: "./api.ts",
  resourceGroupName: "data",
  timeoutSeconds: 120,
  memoryMB: 512,
  runtime: 22,
});
export const worker = defineFunction({
  name: "kitchen-worker",
  entry: "./worker.ts",
  resourceGroupName: "data",
  timeoutSeconds: 600,
  memoryMB: 1024,
  runtime: 22,
});
