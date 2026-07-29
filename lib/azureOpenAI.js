import { AzureOpenAI } from "openai";

export const azureOpenAI = new AzureOpenAI({
  endpoint: process.env.AZURE_OPENAI_ENDPOINT,
  apiKey: process.env.AZURE_OPENAI_API_KEY,
  apiVersion: process.env.AZURE_OPENAI_API_VERSION,
  deployment: process.env.AZURE_OPENAI_DEPLOYMENT,
});

export const CHAT_DEPLOYMENT = process.env.AZURE_OPENAI_DEPLOYMENT;
