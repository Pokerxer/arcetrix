'use strict';

// Wiring: real Mongo store, real chatbot, real Graph API send. Rules live in core.js.

const axios = require('axios');
const InstagramDmMessage = require('../../models/InstagramDmMessage');
const core = require('./core');

const GRAPH_VERSION = process.env.INSTAGRAM_GRAPH_VERSION || 'v23.0';

const config = () => ({
  autoReply: process.env.INSTAGRAM_DM_AUTO_REPLY === 'on',
  verifyToken: process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN || '',
  appSecret: process.env.INSTAGRAM_APP_SECRET || '',
  pageToken: process.env.INSTAGRAM_PAGE_ACCESS_TOKEN || '',
  pageId: process.env.INSTAGRAM_PAGE_ID || '',
  businessId: process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '',
  siteUrl: process.env.INSTAGRAM_DM_SITE_URL || 'https://drinksharbour.com',
});

const store = {
  async insert(row) {
    try {
      await InstagramDmMessage.create(row);
      return true;
    } catch (err) {
      if (err && err.code === 11000) return false;
      throw err;
    }
  },
  async update(mid, patch) {
    await InstagramDmMessage.updateOne({ mid }, { $set: patch });
  },
  async recent(customerId, since, limit) {
    return InstagramDmMessage.find({ customerId, sentAt: { $gte: since } })
      .sort({ sentAt: -1, _id: -1 }).limit(limit).lean();
  },
  async countBotSince(customerId, since) {
    return InstagramDmMessage.countDocuments({ customerId, author: 'bot', sentAt: { $gte: since } });
  },
  async findBotEcho(customerId, text, since) {
    return InstagramDmMessage.findOne({ customerId, author: 'bot', text, sentAt: { $gte: since } }).lean();
  },
};

async function send(customerId, text) {
  const { pageId, pageToken } = config();
  if (!pageId || !pageToken) throw new Error('INSTAGRAM_PAGE_ID / INSTAGRAM_PAGE_ACCESS_TOKEN not set');
  const { data } = await axios.post(
    `https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/messages`,
    { recipient: { id: customerId }, message: { text } },
    { params: { access_token: pageToken }, timeout: 10000 }
  );
  return { messageId: data?.message_id || null };
}

function chatbot({ query, conversationHistory }) {
  // Lazy: the chatbot module pulls in the catalogue + model client.
  const { handleChatbotQuery } = require('../chatbot.service');
  return handleChatbotQuery({ query, conversationHistory, tenantId: null });
}

const log = (msg, err) => console.error(`[instagramDm] ${msg}:`, err?.response?.data || err?.message || err);

async function processWebhook(body) {
  const cfg = config();
  const events = core.parseWebhook(body, { businessId: cfg.businessId });
  const outcomes = [];
  // Sequential: a burst from one customer must see its own earlier rows.
  for (const event of events) {
    try {
      outcomes.push(await core.handleEvent(event, {
        store, chatbot, send, autoReply: cfg.autoReply, siteUrl: cfg.siteUrl, log,
      }));
    } catch (err) {
      log('event failed', err);
      outcomes.push('error');
    }
  }
  return outcomes;
}

module.exports = { config, processWebhook, store, send };
