import 'dotenv/config';
import { checkPortal } from './checks.mjs';

await checkPortal(process.env.APP_URL || 'http://127.0.0.1:3000');
console.log('Readiness, anonymous auth, sign-in and home checks passed.');
