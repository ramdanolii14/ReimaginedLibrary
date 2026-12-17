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
  console.log("\nCopy this value into ADMIN_PASSWORD_HASH in .env.local:\n");
  console.log(hash);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not create password hash.");
  process.exitCode = 1;
} finally {
  terminal.close();
}
