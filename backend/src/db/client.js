import { env } from '../config/env.js';
import { localStore } from './localStore.js';

let ddbDocClient = null;
let sdkCommands = null;

async function getAwsClient() {
  if (ddbDocClient && sdkCommands) {
    return { ddbDocClient, sdkCommands };
  }
  const [{ DynamoDBClient }, libDdb] = await Promise.all([
    import('@aws-sdk/client-dynamodb'),
    import('@aws-sdk/lib-dynamodb')
  ]);
  const client = new DynamoDBClient({ region: env.awsRegion });
  ddbDocClient = libDdb.DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true }
  });
  sdkCommands = {
    GetCommand: libDdb.GetCommand,
    PutCommand: libDdb.PutCommand,
    UpdateCommand: libDdb.UpdateCommand,
    DeleteCommand: libDdb.DeleteCommand,
    ScanCommand: libDdb.ScanCommand,
    QueryCommand: libDdb.QueryCommand,
    TransactWriteCommand: libDdb.TransactWriteCommand
  };
  return { ddbDocClient, sdkCommands };
}

/**
 * Unified database client.
 * Delegates to Amazon DynamoDB in 'aws' mode and LocalAtomicStore in 'mock' mode.
 */
export const db = {
  async get(params) {
    if (env.appMode === 'mock') return localStore.get(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.GetCommand(params));
  },

  async put(params) {
    if (env.appMode === 'mock') return localStore.put(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.PutCommand(params));
  },

  async update(params) {
    if (env.appMode === 'mock') return localStore.update(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.UpdateCommand(params));
  },

  async delete(params) {
    if (env.appMode === 'mock') return localStore.delete(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.DeleteCommand(params));
  },

  async scan(params) {
    if (env.appMode === 'mock') return localStore.scan(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.ScanCommand(params));
  },

  async query(params) {
    if (env.appMode === 'mock') return localStore.query(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.QueryCommand(params));
  },

  async transactWrite(params) {
    if (env.appMode === 'mock') return localStore.transactWrite(params);
    const { ddbDocClient: client, sdkCommands: cmd } = await getAwsClient();
    return client.send(new cmd.TransactWriteCommand(params));
  }
};
