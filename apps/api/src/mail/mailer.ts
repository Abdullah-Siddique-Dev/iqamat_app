import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** Development only: writes each email to a file instead of sending it. */
export function createFileMailer(dir: string): Mailer {
  return {
    async send({ to, subject, text }) {
      await mkdir(dir, { recursive: true });
      const name = `${Date.now()}-${to.replace(/[^a-z0-9@._-]/gi, '_')}.txt`;
      await writeFile(join(dir, name), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
    },
  };
}
