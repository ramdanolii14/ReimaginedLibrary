import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const terminal = createInterface({ input: stdin, output: stdout });

try {
  const password = await terminal.question("Administrator password: ");

  if (password.length < 12) {
    throw new Error("Use a password with at least 12 characters.");
  }

  const hash = await bcrypt.hash(password, 12);
  const escapedHash = hash.replace(/\$/g, "\\$");

  console.log("\nCopy this complete line into .env.local:\n");
  console.log(`ADMIN_PASSWORD_HASH="${escapedHash}"`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not create password hash.");
  process.exitCode = 1;
} finally {
  terminal.close();
}
