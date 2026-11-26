export const LOCAL_MOTION_SIZES = ['256x256', '384x256', '256x384', '512x512',
  '640x360', '854x480', '1280x720', '1920x1080', '2560x1440', '3840x2160',
  '720x1280', '1080x1920', '1440x2560', '2160x3840',
  '720x720', '1080x1080', '1440x1440', '2160x2160',
] as const
export const LOCAL_MOTION_DEFAULT_SIZE = LOCAL_MOTION_SIZES[0]
export type LocalMotionSize = (typeof LOCAL_MOTION_SIZES)[number]

export function localMotionRenderSize(size: LocalMotionSize) {
  const [width, height] = size.split('x').map(Number)
  if (Math.max(width, height) <= 512) return size
  if (width === height) return '512x512'
  return width > height ? '384x256' : '256x384'
}
