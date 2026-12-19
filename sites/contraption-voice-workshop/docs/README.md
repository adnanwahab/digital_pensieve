# Contraption Lab

A playable Rube Goldberg workshop with **57 parts, Three.js rendering, Jolt rigid-body physics, and optional voice controls**. Build on a shallow 3D board, run your machine, inspect the chain reaction in slow motion, and reset to try another idea.

The palette draws inspiration from *The Incredible Machine* and its sequels, alongside general contraption-building extras. All models and icons are original procedural artwork. This is an independent demo, not an exhaustive recreation of any particular edition.

## Start playing

Choose a starter machine, then press **Run machine** or **Space**:

- **The domino effect:** a bowling ball rolls through ramps, tips a row of dominoes, and starts an unnecessarily elaborate finish.
- **Air mail:** a fan, a rising balloon, and a physical rope demonstrate lift, tension, and connected devices.
- **The cheese-powered cannon:** a curious mouse starts a drive wheel that sends activation through the machine.
- **Empty workbench:** begin your own experiment. Add a bell or goal basket for a finish.

Select a part in the drawer and click the board to place it. You can also drag a part from the drawer. Shift-click keeps the placement tool active. Click and drag an existing part to move it; the inspector provides precise position, rotation, duplication, removal, starting-power, and activation controls.

**Pause** freezes the simulation. **Reset** restores the construction as it was before the run. Editing after a run also returns to that original construction. The speed selector offers 0.25×, 0.5×, 1×, and 2× playback; **Step** advances a small simulation interval while paused. Gravity, grid snapping, and zoom are adjustable.

## Parts drawer

| Category | Count | Parts |
| --- | ---: | --- |
| Balls & cargo | 11 | Marble, bowling ball, basketball, baseball, tennis ball, super ball, balloon, bucket, wooden crate, domino, anvil |
| Build & connect | 9 | Wooden plank, ramp, brick wall, straight pipe, pipe elbow, ground block, anchor hook, pulley, rope |
| Motion | 11 | Seesaw, trampoline, pinball bumper, bellows, boxing glove, scissors, drive belt, gear, conveyor belt, windmill, jack-in-the-box |
| Power & light | 9 | Power switch, electric motor, generator, solar panel, electric fan, vacuum cleaner, flashlight, light bulb, magnifying glass |
| Sparks & surprises | 7 | Candle, cannon, dynamite, dynamite plunger, rocket, teapot, thumb tack |
| Little helpers | 10 | Mouse, cat, cheese, fishbowl, mouse motor, monkey bike, victory bell, goal basket, cage, magnet |

The drawer search checks names, aliases, and descriptions. Each selected part has a short description of its role.

## Connecting parts

Choose **Rope**, then click two placed parts. A rope is a Jolt maximum-distance constraint: it allows slack but restrains the endpoints when taut. At least one endpoint must be a moving body for a physical constraint to act. Scissors can sever nearby ropes; popping or removing an endpoint releases its links.

Choose **Belt**, then click a source and a destination. This creates a **directed activation link**: the first device activates the second. Link a switch to a fan, a motor to a conveyor, or a drive wheel through a gear to a cannon.

The **pulley is a fixed anchor**, not a freely running rope routed over a wheel. Two tethers attached to a pulley do not form a shared-length counterweight system. Belts transmit gameplay activation, not physical torque or a gear ratio. These simplifications keep the workshop approachable while preserving real collisions, constrained bodies, and responsive gadgets.

## Voice and typed commands

Click the microphone, allow microphone access, speak a command, and pause briefly. Click the microphone again to stop. The command field accepts the same language without microphone access.

```text
Place a bowling ball at minus 10 16
Add five dominoes at 0 5
Add a balloon top right
Put a tennis ball above the ramp
Select the fan
Rotate it 30 degrees
Move selected left 2
Connect the motor to the conveyor
Connect the balloon to the bucket with rope
Activate the cannon
Slow motion
Run the machine
Pause
Reset
Undo
```

Commands can be joined with **“then”** or a semicolon. Named targets resolve to the selected matching part, or the most recently placed part of that type. “Here” uses the last pointer position on the board. The parser supports spoken numbers and common part aliases; it is a deterministic command parser, not a general-purpose language model.

Voice depends on a supported browser, microphone permission, a secure context (**HTTPS or localhost**), and the availability of that browser's speech service. Chrome and Edge commonly expose the relevant recognition interface; support may vary by browser, operating system, language, and policy. Unsupported or unavailable recognition leaves the typed controls usable.

**Privacy:** this app requests speech recognition only after a microphone click. It does not implement an audio recording/upload backend and requires no API key. The browser's recognition provider may process audio remotely; this is not a promise of on-device or offline speech recognition. The app stores the current machine layout in browser local storage, not recorded audio. See the [Web Speech API specification](https://webaudio.github.io/web-speech-api/) for the browser API and its privacy model.

## Keyboard controls

| Key | Action |
| --- | --- |
| Space | Run / pause |
| R / Shift-R | Rotate selected part ±15° |
| Arrow keys | Move selected part by 0.25 units |
| Escape | Return to the selection tool |
| Delete / Backspace | Remove selected part |
| Ctrl/Cmd-Z | Undo |
| Ctrl/Cmd-Shift-Z | Redo |
| Ctrl/Cmd-D | Duplicate selected part |
| Mouse wheel | Zoom |

Keyboard editing is suspended while typing in a form field or using the help dialog.

## Save a machine

The latest construction is saved in this browser when local storage is available. **Save** downloads a portable JSON machine file; **Open** restores one. Keep an exported file if you want to move a machine between browsers or retain it after clearing browser data.

Saved files contain the starting layout, links, and gravity. They do not contain a recording of a running simulation. The workshop caps editable layouts at **220 parts**, and an individual placement command at **40 parts**.

## Physics and deliberate simplifications

**Jolt** handles gravity, body motion, collisions, mass, restitution, friction, the seesaw hinge, and rope distance constraints. Bodies move in the XY construction plane and rotate around Z. **Three.js** supplies the 3D models, lighting, shadows, effects, and interactive camera.

Fans, vacuum, magnets, conveyors, springs, rockets, and explosions apply gameplay forces or impulses to Jolt bodies. Switches, lights, fuses, belts, and goals use explicit trigger rules. Mouse and cat movement uses simple target-seeking behavior. These are playful approximations: there is no fluid solver, thermal model, electrical circuit simulation, toothed-gear solver, or general robot intelligence.

Some visible details are decorative. Collision shapes are spheres, boxes, and compound boxes; handles, spokes, fine mesh, and cartoon characters do not have exact mesh collisions. Graphics show depth, but the machine intentionally stays planar. Performance depends on the browser and device; browser tabs pause the machine when hidden.

## Run the static app locally

The complete web app is in `dist/`, including vendored JavaScript dependencies. Serve that directory over HTTP rather than opening `index.html` with a `file:` URL:

```bash
python3 -m http.server 8000 --directory dist
```

Open **http://localhost:8000/**. There is no backend, database, build step, microphone server, or OpenAI API key to configure. The scene can run with its local static assets; the browser's speech-recognition service may still need a network connection. A browser with WebGL 2 and WebAssembly is required.

Pinned dependencies in this project:

| Dependency | Version | Role |
| --- | --- | --- |
| `three` | `0.180.0` | WebGL rendering and scene interaction |
| `jolt-physics` | `1.1.2` | Browser WebAssembly rigid-body simulation |

`catalog.js` defines parts and procedural artwork; `physics.js` owns Jolt objects and constraints; `machine.js` implements contraption behavior; `presets.js` contains starter layouts; `voice.js` handles recognition and command parsing; `app.js` connects the scene and interface.

## References

- [JoltPhysics.js source and browser examples](https://github.com/jrouwe/JoltPhysics.js)
- [Three.js documentation](https://threejs.org/docs/)
- [Web Speech API specification](https://webaudio.github.io/web-speech-api/)
- [Original Sierra *The Incredible Machine 2* manual, mirrored PDF](https://pexy.io/wp-content/uploads/2025/06/the-incredible-machine-2-manual.pdf), especially its parts descriptions on printed pages 39–51. Used to research recognizable contraption categories, not to reproduce its artwork or prose.

## Graphics fallback and verification

The normal renderer is Three.js WebGL 2 with lighting and shadows. If WebGL 2 is unavailable, the app projects the same Three.js model geometry through a Canvas2D software renderer. Jolt physics stays unchanged. The software view uses simpler shading, coarser round shapes, and a 30 FPS rendering cap. It has no shadows or postprocessing.

Run `npm test` to reproduce the 9 focused physics checks, 16 gameplay behavior checks, and the voice parser/explicit microphone-startup checks. The three starter machines also completed in the browser, with placement, rotation, rope creation, drag editing, and undo checked through the UI. Live microphone recognition still depends on the user's browser, microphone, permissions, and speech provider.
