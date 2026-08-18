/**
 * Inbound webhook routes.
 *
 * Mounted separately from the JSON API because the constraints are different:
 * form-encoded bodies, signature verification on the raw parameters, TwiML
 * responses, and a hard rule that we always return 200 to the provider once a
 * message is verified — a non-200 makes Twilio retry, and a retry storm on a
 * transient database error would flood the claim with duplicates.
 */

import express from 'express';
import { handleInbound } from '../intake/router.js';
import {
  parseTwilioWebhook, twiml, twilioConfigFromEnv, verifyTwilioSignature,
} from '../intake/twilio.js';

export function webhookRouter(): express.Router {
  const router = express.Router();

  // Twilio posts application/x-www-form-urlencoded.
  router.use('/twilio', express.urlencoded({ extended: false, limit: '1mb' }));

  router.post('/twilio/whatsapp', async (req, res) => {
    const config = twilioConfigFromEnv();
    if (!config) {
      console.error('[webhook] Twilio credentials not configured; rejecting');
      return res.status(503).type('text/xml').send(twiml(''));
    }

    const params = req.body as Record<string, string>;

    // Verify before doing anything else — including before touching the
    // database or fetching media from URLs in the body.
    const ok = verifyTwilioSignature(
      config.authToken,
      config.webhookUrl,
      params,
      req.get('X-Twilio-Signature'),
    );
    if (!ok) {
      console.error('[webhook] signature verification failed from', req.ip);
      return res.status(403).type('text/xml').send(twiml(''));
    }

    try {
      const message = await parseTwilioWebhook(config, params);
      const result = handleInbound(message);

      // Deliberately not logging the message body: site messages carry
      // commercially sensitive detail and logs are the least protected place
      // it could sit.
      console.log(`[webhook] ${result.outcome} from ${message.from} (${message.attachments.length} media)`);

      return res.type('text/xml').send(twiml(result.reply));
    } catch (err) {
      console.error('[webhook] handling failed:', (err as Error).message);
      // 200 with an apology, not a 500: a 500 makes Twilio redeliver, and a
      // redelivered message that fails the same way just repeats forever.
      return res.type('text/xml').send(
        twiml('Something went wrong saving that. It has not been logged — please try again.'),
      );
    }
  });

  return router;
}
