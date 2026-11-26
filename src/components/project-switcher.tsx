'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FolderIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  XMarkIcon,
  CheckIcon,
} from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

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
  onNewChat: () => void
}

const PROJECT_COLORS = [
  'indigo', 'blue', 'emerald', 'amber', 'rose', 'purple', 'orange', 'cyan', 'pink', 'slate',
]

function getColorClasses(color: string) {
  const base = color === 'indigo' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300' :
             color === 'blue' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
             color === 'emerald' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' :
             color === 'amber' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' :
             color === 'rose' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' :
             color === 'purple' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' :
             color === 'orange' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' :
             color === 'cyan' ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300' :
             color === 'pink' ? 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300' :
             'bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-300'
  return base
}

function getColorDot(color: string) {
  const base = color === 'indigo' ? 'bg-indigo-500' :
             color === 'blue' ? 'bg-blue-500' :
             color === 'emerald' ? 'bg-emerald-500' :
             color === 'amber' ? 'bg-amber-500' :
             color === 'rose' ? 'bg-rose-500' :
             color === 'purple' ? 'bg-purple-500' :
             color === 'orange' ? 'bg-orange-500' :
             color === 'cyan' ? 'bg-cyan-500' :
             color === 'pink' ? 'bg-pink-500' :
             'bg-slate-500'
  return base
}

export function ProjectSwitcher({ currentProjectId, onSelectProject, onNewChat }: ProjectSwitcherProps) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editColor, setEditColor] = useState('indigo')
  const [editInstructions, setEditInstructions] = useState('')
  const [notice, setNotice] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)

  const loadProjects = async () => {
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
    void loadProjects()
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
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function createProject() {
    setNotice('')
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), description: editDescription.trim() || undefined, color: editColor }),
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
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Project could not be created.')
    }
  }

  async function updateProject(projectId: string) {
    setNotice('')
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), description: editDescription.trim() || undefined, color: editColor, instructions: editInstructions.trim() || undefined }),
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
    }
  }

  async function deleteProject(projectId: string) {
    if (!confirm('Delete this project? Conversations will be unassigned but not deleted.')) return
    try {
      const response = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Project could not be deleted.')
      setProjects((current) => current.filter((p) => p.id !== projectId))
      if (currentProjectId === projectId) onSelectProject(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Project could not be deleted.')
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
      <Button variant="ghost" size="sm" className="h-9 w-32 sm:w-40 justify-center gap-2" disabled>
        <FolderIcon className="h-4 w-4 animate-pulse" aria-hidden="true" />
        <span className="truncate animate-pulse bg-sidebar-border h-4 w-20 rounded" />
        <ChevronDownIcon className="h-4 w-4 animate-pulse" aria-hidden="true" />
      </Button>
    )
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <Button
        variant="outline"
        size="sm"
        className="h-9 w-32 sm:w-40 justify-start gap-2 text-left"
        onClick={() => { setOpen(!open); setEditingId(null); setCreating(false); setNotice('') }}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={currentProject ? `Current project: ${currentProject.name}` : 'No project selected'}
      >
        <span className={`flex h-2.5 w-2.5 rounded-full shrink-0 ${getColorDot(currentProject?.color ?? 'indigo')}`} aria-hidden="true" />
        <span className="truncate flex-1 text-sm">
          {currentProject ? currentProject.name : 'No project'}
        </span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </Button>

      {open && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1.5 rounded-xl border border-border bg-popover shadow-lg animate-slide-down min-w-[280px] max-w-xs">
          <div className="p-3 border-b border-border flex items-center gap-2">
            <h3 className="text-sm font-semibold text-text-primary flex-1">Projects</h3>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setOpen(false); setEditingId(null); setCreating(false) }} aria-label="Close">
              <XMarkIcon className="h-4 w-4" />
            </Button>
          </div>

          {creating && (
            <div className="p-3 space-y-3 border-b border-border">
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Project name"
                maxLength={60}
                className="h-9 text-sm"
                autoFocus
                aria-label="Project name"
              />
              <Input
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Description (optional)"
                maxLength={240}
                className="h-9 text-sm"
                aria-label="Project description"
              />
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Project color">
                {PROJECT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    role="radio"
                    aria-checked={editColor === color}
                    onClick={() => setEditColor(color)}
                    className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors ${editColor === color ? 'border-primary' : 'border-transparent hover:border-border'}`}
                  >
                    <span className={`h-3 w-3 rounded ${getColorDot(color)}`} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={createProject} disabled={!editName.trim() || creating}>
                  Create
                </Button>
                <Button variant="ghost" size="sm" onClick={cancelEdit}>
                  Cancel
                </Button>
              </div>
              {notice && <p className="text-xs text-error animate-slide-down">{notice}</p>}
            </div>
          )}

          {editingId && (
            <div className="p-3 space-y-3 border-b border-border">
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Project name"
                maxLength={60}
                className="h-9 text-sm"
                autoFocus
                aria-label="Project name"
              />
              <Input
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Description (optional)"
                maxLength={240}
                className="h-9 text-sm"
                aria-label="Project description"
              />
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Project color">
                {PROJECT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    role="radio"
                    aria-checked={editColor === color}
                    onClick={() => setEditColor(color)}
                    className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors ${editColor === color ? 'border-primary' : 'border-transparent hover:border-border'}`}
                  >
                    <span className={`h-3 w-3 rounded ${getColorDot(color)}`} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <textarea
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                placeholder="Custom instructions for this project (optional)"
                maxLength={2000}
                rows={3}
                className="h-20 text-sm p-2 rounded-lg border border-border bg-background focus:ring-2 focus:ring-primary focus:border-primary"
                aria-label="Project instructions"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => updateProject(editingId!)} disabled={!editName.trim()}>
                  Save
                </Button>
                <Button variant="ghost" size="sm" onClick={cancelEdit}>
                  Cancel
                </Button>
              </div>
              {notice && <p className="text-xs text-error animate-slide-down">{notice}</p>}
            </div>
          )}

          {!creating && !editingId && (
            <div className="max-h-80 overflow-y-auto">
              <ul className="divide-y divide-border" role="listbox" aria-label="Projects">
                <li>
                  <button
                    type="button"
                    role="option"
                    aria-selected={currentProjectId === null}
                    onClick={() => { onSelectProject(null); setOpen(false) }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm transition-colors ${currentProjectId === null ? 'bg-primary-light text-primary' : 'text-text-secondary hover:bg-sidebar-hover'}`}
                  >
                    <FolderIcon className="h-5 w-5 shrink-0 text-text-tertiary" aria-hidden="true" />
                    <span className="truncate">No project (all conversations)</span>
                    {currentProjectId === null && <CheckIcon className="h-4 w-4 shrink-0 ml-auto text-primary" aria-hidden="true" />}
                  </button>
                </li>
                {projects.map((project) => (
                  <li key={project.id}>
                    <div className="relative group">
                      <button
                        type="button"
                        role="option"
                        aria-selected={currentProjectId === project.id}
                        onClick={() => { onSelectProject(project.id); setOpen(false) }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm transition-colors ${currentProjectId === project.id ? 'bg-primary-light text-primary' : 'text-text-secondary hover:bg-sidebar-hover'}`}
                      >
                        <span className={`flex h-2.5 w-2.5 rounded-full shrink-0 ${getColorDot(project.color)}`} aria-hidden="true" />
                        <div className="flex-1 min-w-0 flex flex-col">
                          <span className="truncate font-medium">{project.name}</span>
                          <span className="text-[10px] truncate text-text-tertiary">{project.conversationCount} conversation{project.conversationCount !== 1 ? 's' : ''}</span>
                        </div>
                        {currentProjectId === project.id && <CheckIcon className="h-4 w-4 shrink-0 ml-auto text-primary" aria-hidden="true" />}
                      </button>
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          className="rounded-lg p-1.5 text-text-tertiary hover:bg-sidebar-hover hover:text-text-primary transition-colors"
                          onClick={(e) => { e.stopPropagation(); startEdit(project) }}
                          aria-label={`Edit "${project.name}"`}
                        >
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className="rounded-lg p-1.5 text-text-tertiary hover:bg-sidebar-hover hover:text-error transition-colors"
                          onClick={(e) => { e.stopPropagation(); deleteProject(project.id) }}
                          aria-label={`Delete "${project.name}"`}
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
                {!projects.length && (
                  <li className="px-3 py-6 text-center">
                    <FolderIcon className="mx-auto h-8 w-8 text-text-tertiary" aria-hidden="true" />
                    <p className="mt-2 text-sm text-text-secondary">No projects yet</p>
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className="p-3 border-t border-border">
            <Button variant="outline" className="w-full justify-start gap-2" onClick={startCreate}>
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              New project
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}