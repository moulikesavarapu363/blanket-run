import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { createSeedData } from '../db/seedData.js';
import { env } from '../config/env.js';

async function run() {
  const client = new DynamoDBClient({ region: env.awsRegion });
  const docClient = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true }
  });

  const seed = createSeedData();
  for (const [tableName, items] of Object.entries(seed)) {
    console.log(`Seeding ${items.length} items into ${tableName}...`);
    for (const item of items) {
      await docClient.send(
        new PutCommand({
          TableName: tableName,
          Item: item
        })
      );
    }
  }
  console.log('DynamoDB seeding completed successfully.');
}

run().catch((err) => {
  console.error('Failed to seed DynamoDB:', err);
  process.exit(1);
});
