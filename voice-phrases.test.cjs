const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const ts = require("typescript");
const { buildSync } = require("esbuild");

test("every record-answer template keeps its values in each additional voice language", () => {
  const compiled = buildSync({ entryPoints: ["voicePhrases.ts"], bundle: true, format: "cjs", write: false });
  const entry = { exports: {} };
  require("node:vm").runInNewContext(compiled.outputFiles[0].text, { module: entry });
  const { phrase, renderPhrase } = entry.exports;
  const facts = ts.createSourceFile("liveFacts.ts", fs.readFileSync("liveFacts.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const examples = [];
  function collect(node) {
    if (ts.isCallExpression(node) && node.expression.getText() === "say") {
      const arg = node.arguments[0];
      if (ts.isStringLiteral(arg)) examples.push([arg.text]);
      else if (ts.isTaggedTemplateExpression(arg)) {
        const template = arg.template;
        const parts = [template.head.text, ...template.templateSpans.map(s => s.literal.text)];
        const values = template.templateSpans.map((_, i) => "VALUE_" + i);
        examples.push([phrase(parts, ...values), ...values]);
      } else assert.equal(arg.getText(), "...displayNames[name]");
    }
    if (ts.isVariableDeclaration(node) && node.name.getText() === "displayNames") {
      for (const prop of node.initializer.properties) examples.push([prop.initializer.elements[0].text]);
    }
    ts.forEachChild(node, collect);
  }
  collect(facts);
  const scripts = { ta: /\p{Script=Tamil}/u, kn: /\p{Script=Kannada}/u, gu: /\p{Script=Gujarati}/u,
    te: /\p{Script=Telugu}/u, bn: /\p{Script=Bengali}/u, pa: /\p{Script=Gurmukhi}/u };
  for (const [language, script] of Object.entries(scripts)) {
    for (const [input, ...values] of examples) {
      const output = renderPhrase(input, language);
      assert.match(output, script, language + ": " + renderPhrase(input, "en"));
      assert.deepEqual((output.match(/VALUE_\d+/g) || []).sort(), [...values].sort());
    }
  }
});
