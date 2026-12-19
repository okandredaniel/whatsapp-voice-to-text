#!/usr/bin/env node
import { run } from "../src/cli.js";
import { UserError } from "../src/errors.js";

try {
  process.exitCode = await run(process.argv.slice(2));
} catch (error) {
  const expected = error instanceof UserError;
  console.error(expected ? error.message : `Something went wrong: ${error.message}`);
  if (process.env.DEBUG) console.error(error);
  else if (!expected) console.error("Run it again with DEBUG=1 to see the details.");
  process.exitCode = 1;
}
