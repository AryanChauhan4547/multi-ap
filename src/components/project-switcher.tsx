'use client'

import { useEffect, useRef, useState } from 'react'
import { usePresenceState } from '@/lib/motion/presence'
import {
  FolderIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  ChevronDownIcon,
  XMarkIcon,
  CheckIcon,
} from '@heroicons/react/24/outline'

type Project = {
  id: string
  name: string
  description?: string | null
  instructions?: string | null
  color: string
  conversationCount: number
  createdAt: string
  updatedAt: string
}

type ProjectSwitcherProps = {
  currentProjectId: string | null
  onSelectProject: (projectId: string | null) => void
  onNewChat?: () => void
}

const PROJECT_COLORS = [
  'indigo', 'blue', 'emerald', 'amber', 'rose', 'purple', 'orange', 'cyan', 'pink', 'slate',
] as const

function getColorDot(color: string) {
  switch (color) {
    case 'indigo': return 'bg-indigo-500'
    case 'blue': return 'bg-blue-500'
    case 'emerald': return 'bg-emerald-500'
    case 'amber': return 'bg-amber-500'
    case 'rose': return 'bg-rose-500'
    case 'purple': return 'bg-purple-500'
    case 'orange': return 'bg-orange-500'
    case 'cyan': return 'bg-cyan-500'
    case 'pink': return 'bg-pink-500'
    default: return 'bg-[var(--omni-text-subtle)]'
  }
}

export function ProjectSwitcher({ currentProjectId, onSelectProject, onNewChat }: ProjectSwitcherProps) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editColor, setEditColor] = useState('indigo')
  const [editInstructions, setEditInstructions] = useState('')
  const [notice, setNotice] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)
  const dropdownPresence = usePresenceState(open, 190)

  async function loadProjects() {
    try {
      const response = await fetch('/api/projects', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Projects could not be loaded.')
      setProjects(result.projects ?? [])
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Projects could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetch('/api/projects', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Projects could not be loaded.')
        if (active) setProjects(result.projects ?? [])
      })
      .catch((error) => {
        if (active) setNotice(error instanceof Error ? error.message : 'Projects could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false)
        setEditingId(null)
        setCreating(false)
        setNotice('')
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && open) {
        setOpen(false)
        setEditingId(null)
        setCreating(false)
        setNotice('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  async function createProject() {
    if (!editName.trim() || submitting) return
    setSubmitting(true)
    setNotice('')
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || undefined,
          color: editColor,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Project could not be created.')
      setCreating(false)
      setEditName('')
      setEditDescription('')
      setEditColor('indigo')
      setEditInstructions('')
      await loadProjects()
      onSelectProject(result.project.id)
      onNewChat?.()
      setOpen(false)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Project could not be created.')
    } finally {
      setSubmitting(false)
    }
  }

  async function updateProject(projectId: string) {
    if (!editName.trim() || submitting) return
    setSubmitting(true)
    setNotice('')
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || undefined,
          color: editColor,
          instructions: editInstructions.trim() || undefined,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Project could not be updated.')
      setEditingId(null)
      setEditName('')
      setEditDescription('')
      setEditInstructions('')
      await loadProjects()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Project could not be updated.')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteProject(projectId: string) {
    if (submitting) return
    if (!confirm('Delete this project? Conversations will be unassigned but not deleted.')) return
    setSubmitting(true)
    setNotice('')
    try {
      const response = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Project could not be deleted.')
      setProjects((current) => current.filter((p) => p.id !== projectId))
      if (currentProjectId === projectId) onSelectProject(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Project could not be deleted.')
    } finally {
      setSubmitting(false)
    }
  }

  function startCreate() {
    setCreating(true)
    setOpen(true)
    setEditingId(null)
    setEditName('')
    setEditDescription('')
    setEditColor('indigo')
    setEditInstructions('')
    setNotice('')
  }

  function startEdit(project: Project) {
    setCreating(false)
    setEditingId(project.id)
    setEditName(project.name)
    setEditDescription(project.description ?? '')
    setEditColor(project.color)
    setEditInstructions(project.instructions ?? '')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId(null)
    setCreating(false)
    setEditName('')
    setEditDescription('')
    setEditColor('indigo')
    setEditInstructions('')
    setNotice('')
  }

  const currentProject = projects.find((p) => p.id === currentProjectId)

  if (loading) {
    return (
      <button
        type="button"
        disabled
        className="omni-btn-secondary h-8 w-40 justify-between px-2.5 text-xs"
        aria-label="Loading projects"
      >
        <span className="flex items-center gap-2 min-w-0">
          <FolderIcon className="h-3.5 w-3.5 shrink-0 text-[var(--omni-text-subtle)]" aria-hidden="true" />
          <span className="omni-skeleton h-3 w-20 rounded" />
        </span>
        <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-[var(--omni-text-subtle)]" aria-hidden="true" />
      </button>
    )
  }

  return (
    <div
      data-motion-id="MOTION-000281"
      data-presence-phase={dropdownPresence.phase}
      className="relative"
      ref={dropdownRef}
    >
      <button
        data-motion-id="MOTION-000282"
        type="button"
        className={`omni-btn-secondary h-8 max-w-[14rem] justify-between gap-2 px-2.5 text-xs transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.97] ${
          currentProject
            ? 'border-[var(--omni-accent)]/40 bg-[var(--omni-accent-soft)]/35 shadow-xs'
            : ''
        }`}
        onClick={() => {
          setOpen((prev) => !prev)
          setEditingId(null)
          setCreating(false)
          setNotice('')
        }}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={currentProject ? `Current project: ${currentProject.name}` : 'No project selected'}
      >
        <span className="flex min-w-0 items-center gap-2">
          {currentProject ? (
            <span className={`h-2 w-2 shrink-0 rounded-full ${getColorDot(currentProject.color)}`} aria-hidden="true" />
          ) : (
            <FolderIcon className="h-3.5 w-3.5 shrink-0 text-[var(--omni-text-subtle)]" aria-hidden="true" />
          )}
          <span className="truncate font-medium text-[var(--omni-text)]">
            {currentProject ? currentProject.name : 'All conversations'}
          </span>
        </span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 shrink-0 text-[var(--omni-text-muted)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {dropdownPresence.rendered && (
        <div
          className={`omni-card absolute left-0 top-full z-50 mt-1.5 w-[min(21rem,calc(100vw-2rem))] origin-top-left overflow-hidden shadow-[var(--omni-shadow-lg)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            dropdownPresence.phase === 'entered'
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1.5 scale-[0.97] opacity-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 px-3.5 py-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
              Projects
            </h3>
            <button
              type="button"
              className="rounded-lg p-1 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)]"
              onClick={() => {
                setOpen(false)
                cancelEdit()
              }}
              aria-label="Close projects menu"
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {(creating || editingId) && (
            <div className="space-y-3 border-b border-[var(--omni-border)] p-3.5">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Project name"
                maxLength={60}
                className="omni-input h-9 px-3 py-1.5 text-xs"
                autoFocus
                aria-label="Project name"
              />
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Description (optional)"
                maxLength={240}
                className="omni-input h-9 px-3 py-1.5 text-xs"
                aria-label="Project description"
              />
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Project color">
                {PROJECT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    role="radio"
                    aria-checked={editColor === color}
                    aria-label={color}
                    onClick={() => setEditColor(color)}
                    className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] ${
                      editColor === color
                        ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)]'
                        : 'border-transparent hover:border-[var(--omni-border-strong)]'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full ${getColorDot(color)}`} aria-hidden="true" />
                  </button>
                ))}
              </div>
              {editingId && (
                <textarea
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  placeholder="Custom instructions for this project (optional)"
                  maxLength={2000}
                  rows={3}
                  className="omni-input min-h-[5rem] resize-y px-3 py-2 text-xs leading-5"
                  aria-label="Project instructions"
                />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="omni-btn-primary h-8 px-3 text-xs"
                  onClick={() => (editingId ? void updateProject(editingId) : void createProject())}
                  disabled={!editName.trim() || submitting}
                >
                  {submitting ? 'Saving…' : editingId ? 'Save' : 'Create'}
                </button>
                <button
                  type="button"
                  className="omni-btn-secondary h-8 px-3 text-xs"
                  onClick={cancelEdit}
                  disabled={submitting}
                >
                  Cancel
                </button>
              </div>
              {notice && (
                <p role="alert" className="text-xs text-[var(--omni-danger)]">
                  {notice}
                </p>
              )}
            </div>
          )}

          {!creating && !editingId && (
            <div className="max-h-72 overflow-y-auto">
              {notice && (
                <p role="alert" className="border-b border-[var(--omni-border)] bg-[var(--omni-danger)]/10 px-3.5 py-2 text-xs text-[var(--omni-danger)]">
                  {notice}
                </p>
              )}
              <ul className="divide-y divide-[var(--omni-border)]" role="listbox" aria-label="Projects">
                <li>
                  <button
                    type="button"
                    role="option"
                    aria-selected={currentProjectId === null}
                    onClick={() => {
                      onSelectProject(null)
                      setOpen(false)
                    }}
                    className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--omni-ring)] ${
                      currentProjectId === null
                        ? 'bg-[var(--omni-accent-soft)] font-medium text-[var(--omni-accent)]'
                        : 'text-[var(--omni-text-muted)] hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]'
                    }`}
                  >
                    <FolderIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1 truncate">No project (all conversations)</span>
                    {currentProjectId === null && (
                      <CheckIcon className="h-4 w-4 shrink-0 text-[var(--omni-accent)]" aria-hidden="true" />
                    )}
                  </button>
                </li>
                {projects.map((project) => {
                  const selected = currentProjectId === project.id
                  return (
                    <li key={project.id} className="group flex items-center gap-1 pr-2">
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onSelectProject(project.id)
                          setOpen(false)
                        }}
                        className={`flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--omni-ring)] ${
                          selected
                            ? 'bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]'
                            : 'text-[var(--omni-text)] hover:bg-[var(--omni-surface-2)]'
                        }`}
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${getColorDot(project.color)}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{project.name}</span>
                          {project.description && (
                            <span className="mt-0.5 block truncate text-[11px] text-[var(--omni-text-subtle)]">
                              {project.description}
                            </span>
                          )}
                        </span>
                        <span className="omni-badge shrink-0 text-[10px]">
                          {project.conversationCount}
                        </span>
                        {selected && (
                          <CheckIcon className="h-4 w-4 shrink-0 text-[var(--omni-accent)]" aria-hidden="true" />
                        )}
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                        <button
                          type="button"
                          className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)]"
                          onClick={() => startEdit(project)}
                          aria-label={`Edit ${project.name}`}
                        >
                          <PencilIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="rounded-lg p-1.5 text-[var(--omni-text-subtle)] transition-colors hover:bg-[var(--omni-danger)]/10 hover:text-[var(--omni-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)]"
                          onClick={() => void deleteProject(project.id)}
                          aria-label={`Delete ${project.name}`}
                        >
                          <TrashIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  )
                })}
                {!projects.length && (
                  <li className="px-3.5 py-6 text-center">
                    <FolderIcon className="mx-auto h-7 w-7 text-[var(--omni-text-subtle)]" aria-hidden="true" />
                    <p className="mt-1.5 text-xs text-[var(--omni-text-muted)]">No projects yet</p>
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className="border-t border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 p-2.5">
            <button
              type="button"
              className="omni-btn-secondary h-8 w-full justify-start gap-2 px-3 text-xs"
              onClick={startCreate}
            >
              <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New project</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
