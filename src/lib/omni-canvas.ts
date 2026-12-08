export type ArtifactKind =
  | 'research'
  | 'chat'
  | 'finding'
  | 'script'
  | 'image'
  | 'video'
  | 'audio'
  | 'note'
  | 'report'
  | 'export'

export type ArtifactRelation = 'derived_from' | 'cites' | 'renders' | 'attaches'

export interface CanvasNode {
  id: string
  kind: ArtifactKind
  title: string
  content: string
  sourceRef?: string
  model?: string
  license?: string
  x: number
  y: number
  version: number
  createdAt: string
  updatedAt: string
}

export interface CanvasEdge {
  id: string
  fromNodeId: string
  toNodeId: string
  relation: ArtifactRelation
  createdAt: string
}

export interface CanvasSnapshot {
  id: string
  label: string
  createdAt: string
  nodeCount: number
  edgeCount: number
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

export interface CanvasWorkspaceState {
  projectId: string
  zoom: number
  focusMode: boolean
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  snapshots: CanvasSnapshot[]
  updatedAt: string
}

export interface CanvasTemplate {
  key: 'ai-documentary' | 'product-launch' | 'study-hub'
  name: string
  description: string
  nodes: Array<Omit<CanvasNode, 'createdAt' | 'updatedAt'>>
  edges: Array<{ fromId: string; toId: string; relation: ArtifactRelation }>
}

export const CANVAS_TEMPLATES: CanvasTemplate[] = [
  {
    key: 'ai-documentary',
    name: 'AI Documentary Workspace',
    description: 'Research Source -> Finding -> Script -> Image Prompt -> Video Clip -> Audio Narration -> Final Export',
    nodes: [
      { id: 'n-res', kind: 'research', title: 'Primary Research Sources', content: 'OpenAlex + Wikipedia references on AI history', sourceRef: '/workspace/research', model: 'source-connectors', license: 'CC BY-SA / CC0', x: 40, y: 40, version: 1 },
      { id: 'n-find', kind: 'finding', title: 'Key Historical Findings', content: 'Verified timeline milestones & citations [1], [2]', model: 'qwen3.5:4b', x: 300, y: 40, version: 1 },
      { id: 'n-scr', kind: 'script', title: 'Documentary Narration Script', content: '60-second voiceover arc with shot markers', model: 'qwen3.5:4b', x: 560, y: 40, version: 1 },
      { id: 'n-img', kind: 'image', title: 'Visual Storyboard Frames', content: '16:9 widescreen hero stills (Z-Image Turbo)', sourceRef: '/workspace/image', model: 'local-z-image', x: 300, y: 210, version: 1 },
      { id: 'n-aud', kind: 'audio', title: 'Voiceover', content: '24 kHz WAV narration', sourceRef: '/workspace/media', model: 'say', x: 560, y: 210, version: 1 },
      { id: 'n-vid', kind: 'video', title: 'Edited Documentary Cut', content: 'FFmpeg muxed MP4 + timed SRT subtitles', model: 'ffmpeg-9.0', x: 820, y: 120, version: 1 },
    ],
    edges: [
      { fromId: 'n-res', toId: 'n-find', relation: 'cites' },
      { fromId: 'n-find', toId: 'n-scr', relation: 'derived_from' },
      { fromId: 'n-scr', toId: 'n-img', relation: 'renders' },
      { fromId: 'n-scr', toId: 'n-aud', relation: 'renders' },
      { fromId: 'n-img', toId: 'n-vid', relation: 'attaches' },
      { fromId: 'n-aud', toId: 'n-vid', relation: 'attaches' },
    ],
  },
  {
    key: 'product-launch',
    name: 'Product Launch Kit',
    description: 'Brand Brief -> Landing Copy -> Hero Visuals -> Vertical Shorts -> Final Bundle',
    nodes: [
      { id: 'p-note', kind: 'note', title: 'Brand Positioning & Kit', content: 'Core value prop, tone, accent palette', model: 'brand-kit', x: 40, y: 60, version: 1 },
      { id: 'p-img', kind: 'image', title: '16:9 & 9:16 Launch Visuals', content: 'Thumbnails + social batch resizes', sourceRef: '/workspace/image', model: 'sharp-0.35.5', x: 320, y: 60, version: 1 },
      { id: 'p-vid', kind: 'video', title: '9:16 Product Short Clip', content: 'FFmpeg vertical short export', model: 'ffmpeg-9.0', x: 600, y: 60, version: 1 },
      { id: 'p-exp', kind: 'export', title: 'Launch Package JSON/MD', content: 'Exported deliverables & licenses', sourceRef: '/workspace/workflows', model: 'omniai-v1', x: 860, y: 60, version: 1 },
    ],
    edges: [
      { fromId: 'p-note', toId: 'p-img', relation: 'derived_from' },
      { fromId: 'p-img', toId: 'p-vid', relation: 'renders' },
      { fromId: 'p-vid', toId: 'p-exp', relation: 'derived_from' },
    ],
  },
  {
    key: 'study-hub',
    name: 'Document Study & Quiz Hub',
    description: 'Knowledge Docs -> Grounded Q&A -> Study Notes -> Review Flashcards',
    nodes: [
      { id: 's-res', kind: 'research', title: 'Knowledge Base Sources', content: 'Indexed PDF/Markdown/HTTPS pages', sourceRef: '/workspace/knowledge', model: 'rag-engine', x: 40, y: 60, version: 1 },
      { id: 's-chat', kind: 'chat', title: 'Grounded Q&A Session', content: 'Cited answers [1], [2]', sourceRef: '/workspace/chat', model: 'qwen3.5:4b', x: 320, y: 60, version: 1 },
      { id: 's-rep', kind: 'report', title: 'Flashcards & Adaptive Quiz', content: 'Active recall cards from source facts', sourceRef: '/workspace/workflows', model: 'qwen3.5:4b', x: 600, y: 60, version: 1 },
    ],
    edges: [
      { fromId: 's-res', toId: 's-chat', relation: 'cites' },
      { fromId: 's-chat', toId: 's-rep', relation: 'derived_from' },
    ],
  },
]

export function instantiateCanvasTemplate(projectId: string, templateKey: CanvasTemplate['key']): CanvasWorkspaceState {
  const tpl = CANVAS_TEMPLATES.find((t) => t.key === templateKey) ?? CANVAS_TEMPLATES[0]
  const now = new Date().toISOString()
  const nodes: CanvasNode[] = tpl.nodes.map((n) => ({ ...n, createdAt: now, updatedAt: now }))
  const edges: CanvasEdge[] = tpl.edges.map((e, i) => ({
    id: `e-${i}-${e.fromId}-${e.toId}`,
    fromNodeId: e.fromId,
    toNodeId: e.toId,
    relation: e.relation,
    createdAt: now,
  }))
  return {
    projectId,
    zoom: 1,
    focusMode: false,
    nodes,
    edges,
    snapshots: [],
    updatedAt: now,
  }
}

export function buildArtifactLineage(nodes: CanvasNode[], edges: CanvasEdge[], nodeId: string): { upstream: CanvasNode[]; downstream: CanvasNode[] } {
  const map = new Map(nodes.map((n) => [n.id, n]))
  const upstream = edges.filter((e) => e.toNodeId === nodeId).map((e) => map.get(e.fromNodeId)).filter((n): n is CanvasNode => Boolean(n))
  const downstream = edges.filter((e) => e.fromNodeId === nodeId).map((e) => map.get(e.toNodeId)).filter((n): n is CanvasNode => Boolean(n))
  return { upstream, downstream }
}
