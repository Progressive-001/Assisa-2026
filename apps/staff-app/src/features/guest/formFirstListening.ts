// Hands the form screen (apps/form-first) the staff app's on-device listening, for the bank's kiosk in
// Bank Privacy Mode. The listening code (Whisper in a background thread, and the WebAssembly it runs on)
// is loaded only when that mode first needs it, so the public demo never downloads it. The form screen
// itself carries none of it, so its own build stays small.

import { provideOnDeviceListening } from '../../../../form-first/src/lib/onDeviceListening'

provideOnDeviceListening(() => import('../voice/stt/whisperClient'))
