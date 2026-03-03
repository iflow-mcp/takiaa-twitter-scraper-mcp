#!/usr/bin/env node
import { FastMCP, UserError } from "fastmcp";
import { Scraper } from 'agent-twitter-client';
import dotenv from 'dotenv';
import { z } from "zod";

// Load environment variables from .env file
dotenv.config();

// Create a new FastMCP server
const server = new FastMCP({
  name: "twitter-mcp-server",
  version: "1.0.0",
});

// Global scraper instance
let scraper: Scraper | null = null;

// Check if running in test mode
const isTestMode = process.env.MCP_TEST_MODE === 'true';

// Initialize and authenticate the scraper
async function initScraper() {
  if (scraper) return scraper;

  // In test mode, skip actual authentication
  if (isTestMode) {
    console.log('Running in test mode - skipping real Twitter authentication');
    scraper = new Scraper();
    return scraper;
  }

  // Check for required environment variables
  if (!process.env.TWITTER_USERNAME || !process.env.TWITTER_PASSWORD) {
    throw new UserError('Missing required environment variables: TWITTER_USERNAME and TWITTER_PASSWORD must be set');
  }

  scraper = new Scraper();
  
  try {
    try {
      await scraper.login(
        process.env.TWITTER_USERNAME, 
        process.env.TWITTER_PASSWORD,
        process.env.TWITTER_EMAIL,
        process.env.TWITTER_2FA_SECRET
      );
    } catch (basicAuthError) {
      console.error('Basic authentication failed:', basicAuthError);
      
      if (process.env.TWITTER_API_KEY && 
          process.env.TWITTER_API_SECRET_KEY && 
          process.env.TWITTER_ACCESS_TOKEN && 
          process.env.TWITTER_ACCESS_TOKEN_SECRET) {
        
        await scraper.login(
          process.env.TWITTER_USERNAME,
          process.env.TWITTER_PASSWORD,
          process.env.TWITTER_EMAIL || undefined,
          process.env.TWITTER_API_KEY,
          process.env.TWITTER_API_SECRET_KEY,
          process.env.TWITTER_ACCESS_TOKEN,
          process.env.TWITTER_ACCESS_TOKEN_SECRET
        );
      } else {
        throw new UserError(`Authentication failed: ${basicAuthError.message}`);
      }
    }
    
    return scraper;
  } catch (authError) {
    console.error('Authentication failed:', authError);
    throw new UserError(`Authentication failed: ${authError.message}`);
  }
}

// Add getTweet tool
server.addTool({
  name: "getTweet",
  description: "Get a tweet by its ID",
  parameters: z.object({
    tweetId: z.string().describe("The ID of the tweet to retrieve"),
  }),
  execute: async (args, { log }) => {
    try {
      log.info("Initializing Twitter scraper...");
      const twitterScraper = await initScraper();
      
      // In test mode, return mock data
      if (isTestMode) {
        log.info("Test mode: Returning mock tweet data");
        return JSON.stringify({
          id: args.tweetId,
          text: "This is a mock tweet for testing purposes",
          username: "test_user",
          timestamp: new Date().toISOString()
        });
      }
      
      log.info("Fetching tweet...", { tweetId: args.tweetId });
      const tweet = await twitterScraper.getTweet(args.tweetId);
      log.info("result:",tweet.text);
      log.info("Tweet fetched successfully");
      return tweet.text;
    } catch (error) {
      log.error("Failed to get tweet", { error: error.message });
      throw new UserError(`Failed to get tweet: ${error.message}`);
    }
  },
});

// Add sendTweet tool
server.addTool({
  name: "sendTweet",
  description: "Send a new tweet",
  parameters: z.object({
    text: z.string().describe("The text content of the tweet to send"),
  }),
  execute: async (args, { log }) => {
    try {
      log.info("Initializing Twitter scraper...");
      const twitterScraper = await initScraper();
      
      // In test mode, return mock data
      if (isTestMode) {
        log.info("Test mode: Returning mock send tweet response");
        return JSON.stringify({
          id: "test_tweet_id_" + Date.now(),
          text: args.text,
          status: "success",
          timestamp: new Date().toISOString()
        });
      }
      
      log.info("Sending tweet...");
      const result = await twitterScraper.sendTweet(args.text);
      log.info("result:",await result.json());
      log.info("Tweet sent successfully");
      const resultJson = await result.json();
      return resultJson;
    } catch (error) {
      log.error("Failed to send tweet", { error: error.message });
      throw new UserError(`Failed to send tweet: ${error.message}`);
    }
  },
});

// Start the server
server.start({
  transportType: "stdio", // Use stdio for direct process communication
});