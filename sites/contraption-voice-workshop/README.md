# Contraption Lab — Voice Workshop

The original 57-part Rube Goldberg workshop, recovered from the owner's ChatGPT Site source. The manually saved page identified the Site, but omitted its JavaScript and stylesheet. These files restore the complete app, without the chat export, sign-in wrapper, or Sites annotation widget.

Source: `appgprj_6b16125706d0819190df1e90bf2653ee`, commit `2d682df41307c303e60460f6de2c783dc96d9dac` from [Build Rube Goldberg Demo](https://chatgpt.com/c/6b1611f1-6cc8-83ea-8887-9d79cb39cff7). This workshop is separate from the earlier eight-puzzle `contraption-lab.html` exhibit.

Edit the canonical files in `dist/`:

- `app.js`: interface, editing, playback, browser storage, and file import/export.
- `catalog.js` and `presets.js`: the 57 parts and three starter machines.
- `machine.js` and `physics.js`: gadget behavior and Jolt rigid bodies/constraints.
- `voice.js`: shared spoken/typed command parser and opt-in browser speech recognition.
- `software-renderer.js`: rendering fallback when WebGL is unavailable.
- `index.html` and `style.css`: the workshop layout.
- `vendor/`: bundled Three.js 0.180.0 and Jolt 1.1.2, with licenses.

Run `node scripts/sync-contraption-voice-workshop.mjs` from the repository root after edits. It copies the app to `public/contraption-voice-workshop/` and generates the gallery painting at `public/visualizations/contraption-voice-workshop.html`. The existing Pensieve server serves both; no install, build, API key, or application backend is required.

Inside a museum painting, the workshop reserves room for the hall's link bar and leaves Space and arrow keys to walking. Use the Run button or type “run the machine” there. Standalone shortcuts remain available outside the hall.

Run `npm test --prefix sites/contraption-voice-workshop` for the recovered physics, gameplay, and voice-command checks. See [the workshop guide](docs/README.md) for controls and implementation details.

Browser speech recognition requires HTTPS or localhost and microphone permission. Every command also works in the text bar. The browser's speech provider may process audio remotely. Machines stay in localStorage under `contraption-lab-machine-v1`, or can be saved as JSON files.
