// Writes src/lib/ai/prototypes.json: the vectors of the general categories, computed once with the
// embedding model, so the live app never spends calls on them. Run it again after changing
// CATEGORY_PROTOTYPES or the default embedding model (a test says when it is out of date).
//
//   AWS_PROFILE=<profile> BEDROCK_REGION=us-east-2 node scripts/embed-prototypes.mjs
import { writeFileSync } from 'node:fs'
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { embedMany } from 'ai'
import { CATEGORY_PROTOTYPES } from '../src/lib/categories.ts'

const model = 'amazon.titan-embed-text-v2:0'
const bedrock = createAmazonBedrock({ region: process.env.BEDROCK_REGION ?? 'us-east-1', credentialProvider: fromNodeProviderChain() })
const values = Object.values(CATEGORY_PROTOTYPES)
const { embeddings } = await embedMany({ model: bedrock.embedding(model), values, maxParallelCalls: 4 })
// Unit vectors, kept as 16-bit integers in base64: 55 kB instead of 300.
const packed = (v) => Buffer.from(Int16Array.from(v, (x) => Math.round(x * 32767)).buffer).toString('base64')
writeFileSync('src/lib/ai/prototypes.json', JSON.stringify({ model, vectors: Object.fromEntries(values.map((t, i) => [t, packed(embeddings[i])])) }, null, 1) + '\n')
console.log(`${values.length} categories, ${embeddings[0].length} dimensions`)
