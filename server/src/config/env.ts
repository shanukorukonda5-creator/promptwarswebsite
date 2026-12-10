import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.NODE_ENV === 'test' || process.env.VITEST ? '' : process.env.MONGODB_URI || '',
  geminiApiKey: process.env.NODE_ENV === 'test' || process.env.VITEST ? '' : process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
  enableLiveWeather: process.env.ENABLE_LIVE_WEATHER !== 'false',
  enableLiveRouting: process.env.ENABLE_LIVE_ROUTING === 'true',
  nodeEnv: process.env.NODE_ENV || 'development',
};
