"use client";
import React from "react";

// Minimal, dependency-free Markdown renderer for the agent's answers.
// Supports: ##/### headers, - and 1. lists, **bold**, `code`, _em_, --- rules.

function renderInline(text: string, keyBase: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = regex.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) nodes.push(<strong key={`${keyBase}-${i}`}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) nodes.push(<code key={`${keyBase}-${i}`}>{tok.slice(1, -1)}</code>);
    else if (tok.startsWith("_")) nodes.push(<em key={`${keyBase}-${i}`}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
    i++;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  let ordered = false;

  const flushList = (key: string) => {
    if (!list.length) return;
    const items = list.map((li, idx) => <li key={`${key}-li-${idx}`}>{renderInline(li, `${key}-${idx}`)}</li>);
    blocks.push(ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>);
    list = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (/^###\s+/.test(line)) {
      flushList(`l${idx}`);
      blocks.push(<h3 key={idx}>{renderInline(line.replace(/^###\s+/, ""), `h${idx}`)}</h3>);
    } else if (/^##\s+/.test(line)) {
      flushList(`l${idx}`);
      blocks.push(<h2 key={idx}>{renderInline(line.replace(/^##\s+/, ""), `h${idx}`)}</h2>);
    } else if (/^---+$/.test(line)) {
      flushList(`l${idx}`);
      blocks.push(<hr key={idx} />);
    } else if (/^\s*[-*]\s+/.test(line)) {
      if (ordered) flushList(`l${idx}`);
      ordered = false;
      list.push(line.replace(/^\s*[-*]\s+/, ""));
    } else if (/^\s*\d+\.\s+/.test(line)) {
      if (!ordered) flushList(`l${idx}`);
      ordered = true;
      list.push(line.replace(/^\s*\d+\.\s+/, ""));
    } else if (line.trim() === "") {
      flushList(`l${idx}`);
    } else {
      flushList(`l${idx}`);
      blocks.push(<p key={idx}>{renderInline(line, `p${idx}`)}</p>);
    }
  });
  flushList("l-final");

  return <div className="prose-agri">{blocks}</div>;
}
