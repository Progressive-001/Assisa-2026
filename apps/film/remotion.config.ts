// How Remotion previews and renders the film (README.md).
import { Config } from '@remotion/cli/config'

// The paper is drawn with three.js (WebGL): on Windows the headless browser renders it reliably
// through ANGLE.
Config.setChromiumOpenGlRenderer('angle')
Config.setVideoImageFormat('jpeg')
Config.setJpegQuality(92)
Config.setOverwriteOutput(true)
// The first frame of a clip can take a while to arrive on a busy computer: wait, don't fail.
Config.setDelayRenderTimeoutInMilliseconds(120000)
// Never port 3000 (it belongs to another project on this computer): the Studio and the renderer
// have their own.
Config.setStudioPort(3210)
Config.setRendererPort(3211)
// Renders go outside the repo (videos don't belong in git): see README.md.
Config.setOutputLocation('../../docs/private/film/out.mp4')
