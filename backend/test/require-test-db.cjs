// Read these from the test launcher, before ConfigModule can load backend/.env.
if (!['127.0.0.1', 'localhost', '::1'].includes(process.env.DB_HOST) ||
    !/^smartcafe_e2e(?:_[a-z0-9_]+)?$/.test(process.env.DB_DATABASE || '')) {
  throw new Error('Jest E2E requiert DB_HOST local et une base dédiée smartcafe_e2e.');
}
