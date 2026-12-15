#!/usr/bin/env bash
# Shell wrapper so the repo ESLint (type-aware, TypeScript only) does not lint this tool.
exec node --input-type=module - "$@" <<'EOF'
// Lists the open P001 issues whose dependencies ("Dépend de P001-xxx" in the body)
// are all closed, in roadmap order. Usage: bash ready-issues.sh [--all]
// --all also prints the blocked issues with what blocks them.
import { execFileSync } from 'node:child_process';

const gh = (args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 26 }));

const issues = gh(['issue', 'list', '--state', 'all', '--limit', '500', '--json', 'number,title,state,body,assignees']);
const byCode = new Map();
for (const issue of issues) {
  const code = /^P001-(\d{3})\b/.exec(issue.title)?.[1];
  if (code) byCode.set(Number(code), issue);
}

const openPrs = gh(['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'number,headRefName,body,title']);
const prFor = (number) =>
  openPrs.find((pr) => new RegExp(String.raw`(close[sd]?|fix(e[sd])?|resolve[sd]?) #${number}\b`, 'i').test(pr.body ?? ''));

const dependenciesOf = (body) => {
  const line = /Dépend[^.\n]*/.exec(body ?? '')?.[0] ?? '';
  const codes = new Set();
  for (const [, from, to] of line.matchAll(/P001-(\d{3})(?:\s+à\s+P001-(\d{3}))?/g)) {
    const end = to ? Number(to) : Number(from);
    for (let code = Number(from); code <= end; code += 1) codes.add(code);
  }
  return { line, codes: [...codes] };
};

const showAll = process.argv.includes('--all');
for (const [code, issue] of [...byCode].sort(([a], [b]) => a - b)) {
  if (issue.state !== 'OPEN') continue;
  const { line, codes } = dependenciesOf(issue.body);
  const blockers = codes.filter((dep) => byCode.get(dep)?.state === 'OPEN').map((dep) => `P001-${String(dep).padStart(3, '0')}`);
  const pr = prFor(issue.number);
  const owner = issue.assignees.map((a) => a.login).join(',');
  const tags = [pr ? `PR #${pr.number}` : '', owner ? `@${owner}` : '', /module|ensemble|tickets qui/i.test(line) ? 'vague-deps' : '']
    .filter(Boolean)
    .join(' ');
  if (blockers.length === 0) console.log(`READY   #${issue.number} ${issue.title} ${tags}`);
  else if (showAll) console.log(`blocked #${issue.number} ${issue.title} <- ${blockers.join(', ')} ${tags}`);
}
EOF
