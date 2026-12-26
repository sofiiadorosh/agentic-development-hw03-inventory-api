export function readPasswordFromTerminal(): Promise<string> {
  const { stdin, stdout } = process;
  stdout.write('Password: ');
  stdin.setEncoding('utf8');

  return new Promise((resolve, reject) => {
    let password = '';

    const finish = (settle: () => void) => {
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.off('data', onData).off('end', onEnd).pause();
      stdout.write('\n');
      settle();
    };

    const onEnd = () => finish(() => resolve(password));

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish(() => resolve(password));
        if (stdin.isTTY && (char === '\u0003' || char === '\u0004')) {
          return finish(() => reject(new Error('Cancelled')));
        }
        if (stdin.isTTY && (char === '\u007f' || char === '\b')) password = password.slice(0, -1);
        else password += char;
      }
    };

    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.on('data', onData).on('end', onEnd);
  });
}
