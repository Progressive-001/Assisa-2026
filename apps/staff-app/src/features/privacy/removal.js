// The removal of private details, for the server (server/privateDetails.ts).
//
// The functions are the browser's own (features/assistant/understand.ts): one set of rules, so the
// server removes exactly what the browser removes. They are handed on from this plain file because
// the server's type check (nodenext) can't read that module's imports; what they take and return is
// written out beside it (removal.d.ts), and tests/privacy/serverRemoval.test.ts checks the two agree.
export { digitWords, redact } from '../assistant/understand'
