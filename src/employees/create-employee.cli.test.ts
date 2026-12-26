import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../db/client.js';
import { runCreateEmployeeCli } from './create-employee.cli.js';

describe('employee:create CLI', () => {
  let database: Database;

  beforeEach(() => {
    database = createDatabase(':memory:');
  });

  afterEach(() => {
    database.sqlite.close();
  });

  async function run(args: string[], password = 'correct-horse') {
    let output = '';
    const exitCode = await runCreateEmployeeCli({
      db: database.db,
      args,
      readPassword: async () => password,
      output: {
        write: (chunk: string) => {
          output += chunk;
          return true;
        },
      },
    });
    return { exitCode, output };
  }

  it('creates an Employee and prints its id, email and name', async () => {
    const { exitCode, output } = await run(['--email', 'olena@shop.com', '--name', 'Olena']);

    expect(exitCode).toBe(0);
    expect(output).toContain('id: 1');
    expect(output).toContain('email: olena@shop.com');
    expect(output).toContain('name: Olena');
    expect(output).not.toContain('correct-horse');
  });

  it('stores the email in lowercase', async () => {
    const { exitCode, output } = await run(['--email', 'Olena@Shop.com', '--name', 'Olena']);

    expect(exitCode).toBe(0);
    expect(output).toContain('email: olena@shop.com');
  });

  it.each([
    ['the same email', 'olena@shop.com'],
    ['an email that differs only in case', 'OLENA@shop.COM'],
  ])('refuses %s as already in use', async (_label, secondEmail) => {
    await run(['--email', 'olena@shop.com', '--name', 'Olena']);

    const { exitCode, output } = await run(['--email', secondEmail, '--name', 'Olena Two']);

    expect(exitCode).not.toBe(0);
    expect(output).toContain('Email already in use');
    expect(output).not.toContain('Created Employee');
  });

  it.each([
    ['an invalid email', ['--email', 'not-an-email', '--name', 'Olena'], 'correct-horse', 'email'],
    ['an empty name', ['--email', 'olena@shop.com', '--name', '  '], 'correct-horse', 'Name'],
    [
      'a password shorter than 8 characters',
      ['--email', 'olena@shop.com', '--name', 'Olena'],
      'short',
      'Password',
    ],
  ])('refuses %s and says why', async (_label, args, password, reason) => {
    const { exitCode, output } = await run(args, password);

    expect(exitCode).not.toBe(0);
    expect(output).toContain('Invalid input');
    expect(output).toContain(reason);
    expect(output).not.toContain('Created Employee');
  });

  it('accepts a password of exactly 8 characters', async () => {
    const { exitCode } = await run(['--email', 'olena@shop.com', '--name', 'Olena'], '12345678');

    expect(exitCode).toBe(0);
  });

  it.each([
    ['--email is missing', ['--name', 'Olena']],
    ['--name is missing', ['--email', 'olena@shop.com']],
    [
      'an unknown option is given',
      ['--email', 'olena@shop.com', '--name', 'Olena', '--password', 'x'],
    ],
  ])('prints usage and fails when %s', async (_label, args) => {
    const { exitCode, output } = await run(args);

    expect(exitCode).not.toBe(0);
    expect(output).toContain('Usage: npm run employee:create');
  });
});
