const REDRAW_MS = 250;

/** One line about the model's download, rewritten in place until `end`. Says nothing if nothing comes down. */
export function downloadProgress(stream = process.stderr) {
  const files = new Map();
  let drawnAt = 0;

  function draw() {
    const megabytes = (field) =>
      Math.round([...files.values()].reduce((sum, file) => sum + file[field], 0) / 1e6);
    stream.write(`\rGetting the speech model, once: ${megabytes("loaded")} of ${megabytes("total")} MB   `);
    drawnAt = Date.now();
  }

  return {
    update(event) {
      if (event.status !== "progress" || !event.total) return;
      files.set(event.file, event);
      if (Date.now() - drawnAt >= REDRAW_MS) draw();
    },
    end() {
      if (files.size === 0) return;
      draw();
      stream.write("\n");
    },
  };
}
