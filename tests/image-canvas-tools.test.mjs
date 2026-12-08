import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyCloneStamp,
  applyCubeLutToImageData,
  applyRetouchBrush,
  colorRangeSelect,
  invertSelectionMask,
  magicWandSelect,
  parseCubeLut,
} from '../src/lib/image-canvas-tools.ts'

function makeImageData(w, h, fill = [100, 120, 140, 255]) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill[0]
    data[i + 1] = fill[1]
    data[i + 2] = fill[2]
    data[i + 3] = fill[3]
  }
  return { width: w, height: h, data }
}

test('parseCubeLut parses valid 2x2x2 3D LUT and rejects 1D LUTs', () => {
  const valid = [
    'TITLE "Test Invert"',
    'LUT_3D_SIZE 2',
    '1 1 1',
    '0 1 1',
    '1 0 1',
    '0 0 1',
    '1 1 0',
    '0 1 0',
    '1 0 0',
    '0 0 0',
  ].join('\n')
  const lut = parseCubeLut(valid)
  assert.ok(lut)
  assert.equal(lut.title, 'Test Invert')
  assert.equal(lut.size, 2)
  assert.equal(lut.data.length, 24)

  const img = makeImageData(2, 2, [0, 0, 0, 255])
  applyCubeLutToImageData(img, lut, 1)
  assert.equal(img.data[0], 255)
  assert.equal(img.data[1], 255)
  assert.equal(img.data[2], 255)

  assert.equal(parseCubeLut('LUT_1D_SIZE 4\n0 0 0\n'), null)
})

test('magicWandSelect and colorRangeSelect produce accurate masks and invertSelectionMask flips them', () => {
  const img = makeImageData(4, 4, [10, 10, 10, 255])
  // Set top-left 2x2 to bright red
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      const i = (y * 4 + x) * 4
      img.data[i] = 240
      img.data[i + 1] = 20
      img.data[i + 2] = 20
    }
  }
  const wand = magicWandSelect(img, 0, 0, 20)
  assert.equal(wand[0], 255)
  assert.equal(wand[1], 255)
  assert.equal(wand[4], 255)
  assert.equal(wand[5], 255)
  assert.equal(wand[15], 0)

  const inverted = invertSelectionMask(wand)
  assert.equal(inverted[0], 0)
  assert.equal(inverted[15], 255)

  const range = colorRangeSelect(img, [240, 20, 20], 25)
  assert.equal(range[0], 255)
  assert.equal(range[15], 0)
})

test('applyRetouchBrush (dodge/burn/heal) and applyCloneStamp mutate pixels deterministically', () => {
  const img = makeImageData(10, 10, [100, 100, 100, 255])
  applyRetouchBrush(img, 5, 5, 3, 'dodge', 0.5)
  const centerIdx = (5 * 10 + 5) * 4
  assert.ok(img.data[centerIdx] > 100)

  const img2 = makeImageData(10, 10, [100, 100, 100, 255])
  applyRetouchBrush(img2, 5, 5, 3, 'burn', 0.5)
  assert.ok(img2.data[centerIdx] < 100)

  const img3 = makeImageData(10, 10, [50, 50, 50, 255])
  // Paint bright white source at (2, 2)
  const srcIdx = (2 * 10 + 2) * 4
  img3.data[srcIdx] = 250
  img3.data[srcIdx + 1] = 250
  img3.data[srcIdx + 2] = 250
  applyCloneStamp(img3, 2, 2, 7, 7, 2, 1)
  const dstIdx = (7 * 10 + 7) * 4
  assert.ok(img3.data[dstIdx] > 200)
})
