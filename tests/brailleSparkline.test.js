import assert from "node:assert/strict"
import { test } from "node:test"
import { toBrailleSparkline } from "../src/lib/brailleSparkline.js"

test("braille sparkline packs pairs of data points into Unicode braille glyphs", () => {
  const spark = toBrailleSparkline([0, 1, 2, 4, 8, 12], { min: 0 })
  assert.equal(spark.length, 3)
  for (const ch of spark) {
    const code = ch.charCodeAt(0)
    assert.ok(code >= 0x2800 && code <= 0x28ff)
  }
})
