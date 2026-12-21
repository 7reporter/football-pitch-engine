# Football Pitch Engine

A dependency-free JavaScript Canvas 2D engine for football analytics dashboards, tactical boards, animated match reconstructions and football management interfaces.

**v0.1.0:** working browser library and local demo. All demo data is illustrative; no match-data feeds, third-party assets or proprietary tracking datasets are included.

## Features

- Responsive, high-DPI pitch rendering with metre-based geometry and markings.
- 22 draggable players, team colors and 4 built-in tactical formation presets.
- Pass, shot and dashed run arrows; heatmap overlay and ball marker.
- Keyframe animation for player and ball movement, play/pause and timeline seeking.
- JSON scene import/export, small integration API and TypeScript declarations.
- No browser runtime dependencies. Import directly as an ES module.

## Run the demo

Node.js 20+ is required for the development server and tests.

```bash
npm test
npm run demo
```

Open http://127.0.0.1:4173/demo/ (localhost only). Alternatively, open demo/standalone.html directly in a modern browser; it embeds the engine and demo scripts and needs no server. Change formations, move players, add paths, toggle illustrative heat data, play the sample attack or export the scene. To embed in a website, serve the src module as static JavaScript. The canvas needs a non-zero CSS width and height.

## Use the engine

```html
<canvas id="pitch" style="width:100%;height:480px"></canvas>
<script type="module">
  import { PitchEngine, makeFormation } from './src/index.js';
  const players = [
    ...makeFormation('4-2-3-1', 'home'),
    ...makeFormation('4-4-2', 'away')
  ];
  const engine = new PitchEngine(document.querySelector('#pitch'), {
    scene: {
      players,
      ball: {x:52.5,y:34},
      arrows: [{from:{x:20,y:20},to:{x:40,y:25},type:'pass',color:'#f4ca55'}],
      heatmap: [{x:78,y:25,weight:.9}]
    }
  });
  engine.on('select', player => console.log(player));
  engine.on('change', scene => console.log(scene.players));
</script>
```

Use `engine.destroy()` when unmounting to release animation frames, observers and pointer handlers. In React/Vue/Svelte, create the engine inside the mount effect and destroy on cleanup. Use a canvas ref, not a DOM query on the server.

## Animation example

```js
const start = engine.getScene();
const finish = structuredClone(start);
finish.players[0].x += 5;
finish.ball = {x:75,y:30};
engine.setKeyframes([
  {timeMs: 0, scene: start},
  {timeMs: 2000, scene: finish}
]);
engine.play();          // requestAnimationFrame playback
// engine.pause();
// engine.seek(1000);
```

Keyframes must start at 0 and increase strictly. Matching player IDs are interpolated linearly, along with the ball when present in both frames. Player additions/removals, paths and heatmap changes occur at keyframes. Dragging or replacing a scene clears the previous timeline, so explicitly rebuild keyframes when needed.

## Coordinates and schema

Default pitch: 105 × 68 metres. Origin is top-left, X runs left to right, Y top to bottom. Custom dimensions must be 90–120 m long and 45–90 m wide. `project`/`unproject` convert between world and screen coordinates; the latter clamps to the pitch. Formation positions are templates, not tactical recommendations.

```json
{
  "version": 1,
  "dimensions": {"length": 105, "width": 68},
  "scene": {
    "players": [{"id": "home-9", "team":"home","number":"9","name":"Forward","x":45,"y":30}],
    "arrows": [{"from":{"x":20,"y":30},"to":{"x":45,"y":30},"type":"pass","color":"#f8d66d"}],
    "heatmap": [{"x":60,"y":30,"weight":0.7}],
    "ball": {"x":45,"y":30}
  }
}
```

Point coordinates must be finite and within bounds. IDs are unique per scene; heat weights are in [0, 1]. Colors use six-digit hex. Import text through `importJSON`, not HTML.

### API overview

| API | Purpose |
|---|---|
| new PitchEngine(canvas, options) | Initialize renderer and pointer events |
| makeFormation(name, team, dimensions) | Generate 11 players |
| getScene / setScene | Read or replace state |
| exportJSON / importJSON | Versioned serialization |
| on('select' / 'change' / 'time' / 'finish', callback) | Subscribe; returns unsubscribe |
| setKeyframes / play / pause / seek | Timeline controls |
| render / destroy | Draw / release resources |
| fitViewport / project / unproject | Geometry utilities |
| normalizeScene / frameAt / interpolatePoint | Data and animation helpers |

## Integrating with Transferstaff or other data sources

Convert provider-specific normalized or percentage coordinates into metre values, assign a stable player ID, build a scene, then call setScene. For reconstruction, assemble timestamped scenes from licensed tracking data. The engine displays supplied values; it does not infer tracking coordinates from events or generate xG, pass accuracy or other statistics. Sample heatmaps are point intensity overlays, not kernel density estimation.

## Testing and limitations

The Node tests cover coordinate conversion, formation counts and mirroring, schema validation, keyframe interpolation, canvas interaction with a mock context, and JSON roundtrip. The demo HTTP assets and pitch rendering with a real Canvas backend have been checked. A full interactive browser smoke test could not be run in the build environment because Chromium was unavailable. The demo is intended for modern browsers. Performance with season-scale tracking datasets and accessibility of a standalone canvas require additional work. The demo offers a parallel keyboard-accessible position-editing form.

## Contributing

Issues and PRs for tracking import adapters, richer annotations, pitch orientations, accessibility, SVG export, sample scenes and performance improvements are welcome. Keep contributions original and document data licenses. See CONTRIBUTING.md.

MIT license. This project is independent and not affiliated with any data provider.
