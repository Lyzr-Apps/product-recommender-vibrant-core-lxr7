'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import {
  uploadAndTrainDocument,
  getDocuments,
  deleteDocuments,
  crawlWebsite,
  validateFile,
  type RAGDocument,
} from '@/lib/ragKnowledgeBase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import {
  FiSend,
  FiPlus,
  FiTrash2,
  FiMenu,
  FiX,
  FiUpload,
  FiFile,
  FiGlobe,
  FiChevronDown,
  FiChevronUp,
  FiMessageSquare,
  FiCpu,
  FiLoader,
  FiAlertCircle,
  FiStar,
  FiCheck,
} from 'react-icons/fi'

// --- Constants ---
const AGENT_ID = '699ade6c80c401123b1fc4bc'
const RAG_ID = '699ade523dc9e9e528283eea'
const STORAGE_KEY = 'product-rec-conversations'

// --- Interfaces ---
interface ProductMentioned {
  name: string
  description: string
  highlights: string[]
  fit_reason: string
}

interface ParsedData {
  response: string
  products_mentioned: ProductMentioned[]
  has_recommendations: boolean
  follow_up_suggestion: string
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  parsedData?: ParsedData
  timestamp: string
  isError?: boolean
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  createdAt: string
  updatedAt: string
  sessionId: string
}

// --- Sample Data ---
const SAMPLE_MESSAGES: Message[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'I need a project management tool for a team of 15 people. We want something with good reporting features.',
    timestamp: new Date(Date.now() - 300000).toISOString(),
  },
  {
    id: 'sample-2',
    role: 'assistant',
    content: '',
    parsedData: {
      response: 'Based on your requirements for a **15-person team** with strong reporting capabilities, I have identified two excellent options that would serve your needs well.\n\nBoth solutions offer robust project tracking, but they differ in their approach to reporting and team collaboration. Let me walk you through each one.',
      products_mentioned: [
        {
          name: 'ProTrack Enterprise',
          description: 'A comprehensive project management suite designed for mid-size teams with advanced analytics and reporting dashboards.',
          highlights: [
            'Real-time Gantt charts and burndown reports',
            'Custom dashboard builder with 50+ widget types',
            'Team workload balancing and capacity planning',
            'Automated weekly status report generation',
          ],
          fit_reason: 'Ideal for your 15-person team because it includes advanced reporting features out of the box and scales comfortably up to 50 users without performance degradation.',
        },
        {
          name: 'FlowBoard Pro',
          description: 'A modern, visual project management tool with built-in business intelligence and reporting modules.',
          highlights: [
            'Drag-and-drop Kanban boards with swimlanes',
            'Integrated BI reporting with data export',
            'Time tracking with automatic invoicing',
            'Cross-project resource allocation views',
          ],
          fit_reason: 'Perfect if your team prefers a visual workflow approach. The integrated BI module means you do not need separate reporting tools, saving on additional software costs.',
        },
      ],
      has_recommendations: true,
      follow_up_suggestion: 'Would you like me to compare the pricing plans of these two options, or do you have specific reporting features in mind?',
    },
    timestamp: new Date(Date.now() - 240000).toISOString(),
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'Can you compare the pricing for both?',
    timestamp: new Date(Date.now() - 180000).toISOString(),
  },
  {
    id: 'sample-4',
    role: 'assistant',
    content: '',
    parsedData: {
      response: '## Pricing Comparison\n\nHere is a detailed breakdown of the pricing for both solutions based on your team size of 15:\n\n**ProTrack Enterprise**\n- Monthly: $12/user/month ($180/month total)\n- Annual: $10/user/month ($1,800/year total)\n- Includes all reporting features\n\n**FlowBoard Pro**\n- Monthly: $15/user/month ($225/month total)\n- Annual: $11/user/month ($1,980/year total)\n- BI module included in Pro tier\n\nBoth offer **14-day free trials** so you can evaluate before committing.',
      products_mentioned: [],
      has_recommendations: false,
      follow_up_suggestion: 'Would you like me to help you set up a trial for either of these products?',
    },
    timestamp: new Date(Date.now() - 120000).toISOString(),
  },
]

const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-conv-1',
    title: 'Project management tool for team of 15',
    messages: SAMPLE_MESSAGES,
    createdAt: new Date(Date.now() - 300000).toISOString(),
    updatedAt: new Date(Date.now() - 120000).toISOString(),
    sessionId: 'sample-session-1',
  },
  {
    id: 'sample-conv-2',
    title: 'Enterprise CRM comparison',
    messages: [
      {
        id: 'sample-5',
        role: 'user',
        content: 'What CRM solutions do you recommend for a sales team?',
        timestamp: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    sessionId: 'sample-session-2',
  },
]

// --- Suggested prompts ---
const SUGGESTED_PROMPTS = [
  'Best product for small teams',
  'Compare your enterprise plans',
  'What services do you offer?',
  'Help me find the right solution',
]

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-medium mb-2 tracking-wider font-serif">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm tracking-wider">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-6 py-2 bg-primary text-primary-foreground text-sm tracking-widest uppercase"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Markdown renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-medium">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-medium text-sm mt-3 mb-1 tracking-wider uppercase">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-medium text-base mt-3 mb-1 tracking-wider">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-medium text-lg mt-4 mb-2 tracking-wider">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- Product Card ---
function ProductCard({ product }: { product: ProductMentioned }) {
  const highlights = Array.isArray(product?.highlights) ? product.highlights : []
  return (
    <div className="border border-border bg-card p-6 mt-4">
      <div className="flex items-start justify-between mb-3">
        <h4 className="font-medium text-base tracking-wider font-serif">{product?.name ?? 'Unnamed Product'}</h4>
        <FiStar className="w-4 h-4 text-primary flex-shrink-0 mt-1" />
      </div>
      <p className="text-sm text-muted-foreground leading-relaxed mb-4">{product?.description ?? ''}</p>
      {highlights.length > 0 && (
        <div className="mb-4 space-y-2">
          <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">Key Highlights</p>
          <ul className="space-y-1.5">
            {highlights.map((h, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm">
                <FiCheck className="w-3.5 h-3.5 text-primary mt-0.5 flex-shrink-0" />
                <span className="leading-relaxed">{h}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {product?.fit_reason && (
        <div className="border-t border-border pt-3 mt-3">
          <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium mb-1">Why This Fits</p>
          <p className="text-sm italic text-foreground/80 leading-relaxed">{product.fit_reason}</p>
        </div>
      )}
    </div>
  )
}

// --- Typing indicator ---
function TypingIndicator() {
  return (
    <div className="flex items-center gap-3 px-6 py-4">
      <div className="w-7 h-7 border border-border flex items-center justify-center bg-card">
        <FiCpu className="w-3.5 h-3.5 text-primary" />
      </div>
      <div className="flex gap-1.5 items-center">
        <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  )
}

// --- Chat Message ---
function ChatMessage({
  message,
  onFollowUp,
}: {
  message: Message
  onFollowUp: (text: string) => void
}) {
  const isUser = message.role === 'user'
  const parsed = message.parsedData
  const products = Array.isArray(parsed?.products_mentioned) ? parsed.products_mentioned : []
  const hasRecs = Boolean(parsed?.has_recommendations)
  const followUp = parsed?.follow_up_suggestion ?? ''

  return (
    <div className={cn('px-6 py-4', isUser ? 'flex justify-end' : '')}>
      {isUser ? (
        <div className="max-w-[70%]">
          <div className="bg-primary text-primary-foreground px-5 py-3">
            <p className="text-sm leading-relaxed">{message.content}</p>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1.5 text-right tracking-wider uppercase">
            {formatTimestamp(message.timestamp)}
          </p>
        </div>
      ) : (
        <div className="max-w-[85%]">
          <div className="flex items-start gap-3">
            <div className="w-7 h-7 border border-border flex items-center justify-center bg-card flex-shrink-0 mt-0.5">
              <FiCpu className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              {message.isError ? (
                <div className="border border-destructive/30 bg-destructive/5 px-4 py-3">
                  <div className="flex items-center gap-2 mb-1">
                    <FiAlertCircle className="w-4 h-4 text-destructive" />
                    <span className="text-xs uppercase tracking-widest text-destructive font-medium">Error</span>
                  </div>
                  <p className="text-sm text-destructive/80">{message.content}</p>
                </div>
              ) : parsed ? (
                <div className="space-y-0">
                  <div className="bg-card border border-border px-5 py-4">
                    {renderMarkdown(parsed.response)}
                  </div>
                  {hasRecs && products.length > 0 && (
                    <div className="mt-2">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium mb-1 px-1">Recommendations</p>
                      {products.map((product, idx) => (
                        <ProductCard key={idx} product={product} />
                      ))}
                    </div>
                  )}
                  {followUp && (
                    <button
                      onClick={() => onFollowUp(followUp)}
                      className="mt-3 inline-block border border-border px-4 py-2 text-xs tracking-wider text-foreground/70 hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                    >
                      {followUp}
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-card border border-border px-5 py-4">
                  {renderMarkdown(message.content)}
                </div>
              )}
              <p className="text-[10px] text-muted-foreground mt-1.5 tracking-wider uppercase px-1">
                {formatTimestamp(message.timestamp)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function formatTimestamp(ts: string): string {
  try {
    const d = new Date(ts)
    if (isNaN(d.getTime())) return ''
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'Just now'
    if (diffMin < 60) return `${diffMin}m ago`
    const diffHr = Math.floor(diffMin / 60)
    if (diffHr < 24) return `${diffHr}h ago`
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

function formatConvTimestamp(ts: string): string {
  try {
    const d = new Date(ts)
    if (isNaN(d.getTime())) return ''
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffDay = Math.floor(diffMs / 86400000)
    if (diffDay < 1) return 'Today'
    if (diffDay === 1) return 'Yesterday'
    if (diffDay < 7) return `${diffDay}d ago`
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

// --- Knowledge Base Section ---
function KnowledgeBaseSection() {
  const [expanded, setExpanded] = useState(false)
  const [documents, setDocuments] = useState<RAGDocument[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [crawlUrl, setCrawlUrl] = useState('')
  const [crawling, setCrawling] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchDocs = useCallback(async () => {
    setLoading(true)
    setError(null)
    const result = await getDocuments(RAG_ID)
    if (result.success) {
      setDocuments(Array.isArray(result.documents) ? result.documents : [])
    } else {
      setError(result.error ?? 'Failed to load documents')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (expanded) {
      fetchDocs()
    }
  }, [expanded, fetchDocs])

  const handleFileUpload = async (file: File) => {
    const validation = validateFile(file)
    if (!validation.valid) {
      setError(validation.error ?? 'Invalid file type')
      return
    }
    setUploadStatus(`Uploading ${file.name}...`)
    setError(null)
    const result = await uploadAndTrainDocument(RAG_ID, file)
    if (result.success) {
      setUploadStatus(null)
      await fetchDocs()
    } else {
      setUploadStatus(null)
      setError(result.error ?? 'Upload failed')
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      handleFileUpload(files[0])
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) {
      handleFileUpload(files[0])
    }
  }

  const handleDeleteDoc = async (fileName: string) => {
    setError(null)
    const result = await deleteDocuments(RAG_ID, [fileName])
    if (result.success) {
      setDocuments(prev => prev.filter(d => d.fileName !== fileName))
    } else {
      setError(result.error ?? 'Delete failed')
    }
  }

  const handleCrawl = async () => {
    if (!crawlUrl.trim()) return
    setCrawling(true)
    setError(null)
    const result = await crawlWebsite(RAG_ID, crawlUrl.trim())
    if (result.success) {
      setCrawlUrl('')
      await fetchDocs()
    } else {
      setError(result.error ?? 'Crawl failed')
    }
    setCrawling(false)
  }

  return (
    <div className="border-t border-border">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-5 py-3 text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
      >
        <span className="font-medium">Product Catalog</span>
        {expanded ? <FiChevronUp className="w-3.5 h-3.5" /> : <FiChevronDown className="w-3.5 h-3.5" />}
      </button>
      {expanded && (
        <div className="px-5 pb-4 space-y-3">
          {/* Upload area */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="border border-dashed border-border p-4 text-center cursor-pointer hover:border-primary/50 transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleFileSelect}
              className="hidden"
            />
            <FiUpload className="w-5 h-5 mx-auto text-muted-foreground mb-1.5" />
            <p className="text-xs text-muted-foreground tracking-wider">
              {uploadStatus ?? 'Drop file or click to upload'}
            </p>
            <p className="text-[10px] text-muted-foreground/60 mt-0.5 tracking-wider">PDF, DOCX, TXT</p>
          </div>

          {/* Crawl URL */}
          <div className="flex gap-2">
            <Input
              value={crawlUrl}
              onChange={(e) => setCrawlUrl(e.target.value)}
              placeholder="Website URL to crawl"
              className="text-xs h-8 bg-background"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCrawl()
              }}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleCrawl}
              disabled={crawling || !crawlUrl.trim()}
              className="h-8 px-3 text-xs tracking-wider"
            >
              {crawling ? <FiLoader className="w-3.5 h-3.5 animate-spin" /> : <FiGlobe className="w-3.5 h-3.5" />}
            </Button>
          </div>

          {/* Error */}
          {error && (
            <div className="text-xs text-destructive border border-destructive/30 bg-destructive/5 px-3 py-2">
              {error}
            </div>
          )}

          {/* Document list */}
          {loading ? (
            <p className="text-xs text-muted-foreground tracking-wider text-center py-2">Loading...</p>
          ) : documents.length > 0 ? (
            <div className="space-y-1">
              {documents.map((doc) => (
                <div key={doc.fileName} className="flex items-center justify-between py-1.5 px-2 border border-border group">
                  <div className="flex items-center gap-2 min-w-0">
                    <FiFile className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <span className="text-xs truncate">{doc.fileName}</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeleteDoc(doc.fileName)
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1"
                  >
                    <FiTrash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground tracking-wider text-center py-2">No documents uploaded</p>
          )}
        </div>
      )}
    </div>
  )
}

// --- Agent Status ---
function AgentStatus({ active }: { active: boolean }) {
  return (
    <div className="border-t border-border px-5 py-3">
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2 font-medium">Agent</p>
      <div className="flex items-center gap-2.5">
        <div className={cn('w-2 h-2 rounded-full', active ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30')} />
        <div className="min-w-0">
          <p className="text-xs tracking-wider truncate">Product Recommendation</p>
          <p className="text-[10px] text-muted-foreground tracking-wider">{active ? 'Processing...' : 'Ready'}</p>
        </div>
      </div>
    </div>
  )
}

// --- Main Page ---
export default function Page() {
  // State
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [currentConvId, setCurrentConvId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sampleMode, setSampleMode] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Load conversations from localStorage
  useEffect(() => {
    setMounted(true)
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setConversations(parsed)
          if (parsed.length > 0) {
            setCurrentConvId(parsed[0].id)
          }
        }
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  // Save conversations to localStorage
  useEffect(() => {
    if (mounted && !sampleMode) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations))
      } catch {
        // ignore quota errors
      }
    }
  }, [conversations, mounted, sampleMode])

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversations, currentConvId, loading])

  // Current conversation
  const displayConversations = sampleMode ? SAMPLE_CONVERSATIONS : conversations
  const currentConv = sampleMode
    ? SAMPLE_CONVERSATIONS.find(c => c.id === currentConvId) ?? (SAMPLE_CONVERSATIONS.length > 0 ? SAMPLE_CONVERSATIONS[0] : null)
    : conversations.find(c => c.id === currentConvId) ?? null
  const currentMessages = currentConv?.messages ?? []

  // Set sample mode conv
  useEffect(() => {
    if (sampleMode && SAMPLE_CONVERSATIONS.length > 0) {
      setCurrentConvId(SAMPLE_CONVERSATIONS[0].id)
    }
  }, [sampleMode])

  // Create new conversation
  const createNewConversation = useCallback(() => {
    if (sampleMode) return
    const newConv: Conversation = {
      id: crypto.randomUUID(),
      title: 'New Conversation',
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sessionId: crypto.randomUUID(),
    }
    setConversations(prev => [newConv, ...prev])
    setCurrentConvId(newConv.id)
    setSidebarOpen(false)
  }, [sampleMode])

  // Delete conversation
  const deleteConversation = useCallback((convId: string) => {
    if (sampleMode) return
    setConversations(prev => prev.filter(c => c.id !== convId))
    if (currentConvId === convId) {
      setCurrentConvId(null)
    }
  }, [currentConvId, sampleMode])

  // Select conversation
  const selectConversation = useCallback((convId: string) => {
    setCurrentConvId(convId)
    setSidebarOpen(false)
  }, [])

  // Send message
  const handleSend = useCallback(async (messageText?: string) => {
    const text = (messageText ?? inputValue).trim()
    if (!text || loading || sampleMode) return

    let convId = currentConvId
    let conv = conversations.find(c => c.id === convId)

    // Create new conversation if none selected
    if (!conv) {
      const newConv: Conversation = {
        id: crypto.randomUUID(),
        title: text.length > 50 ? text.slice(0, 50) + '...' : text,
        messages: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sessionId: crypto.randomUUID(),
      }
      convId = newConv.id
      conv = newConv
      setConversations(prev => [newConv, ...prev])
      setCurrentConvId(newConv.id)
    }

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    }

    // Update conversation with user message
    const targetConvId = convId
    setConversations(prev =>
      prev.map(c =>
        c.id === targetConvId
          ? {
              ...c,
              messages: [...c.messages, userMsg],
              title: c.messages.length === 0 ? (text.length > 50 ? text.slice(0, 50) + '...' : text) : c.title,
              updatedAt: new Date().toISOString(),
            }
          : c
      )
    )
    setInputValue('')
    setLoading(true)
    setActiveAgentId(AGENT_ID)

    // Auto-resize textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    try {
      const sessionId = conv?.sessionId ?? crypto.randomUUID()
      const result = await callAIAgent(text, AGENT_ID, { session_id: sessionId })

      let assistantMsg: Message

      if (result.success && result?.response?.result) {
        const data = result.response.result
        assistantMsg = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: typeof data?.response === 'string' ? data.response : JSON.stringify(data),
          parsedData: {
            response: typeof data?.response === 'string' ? data.response : '',
            products_mentioned: Array.isArray(data?.products_mentioned) ? data.products_mentioned : [],
            has_recommendations: Boolean(data?.has_recommendations),
            follow_up_suggestion: typeof data?.follow_up_suggestion === 'string' ? data.follow_up_suggestion : '',
          },
          timestamp: new Date().toISOString(),
        }
      } else {
        assistantMsg = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: result?.error ?? 'Something went wrong. Please try again.',
          timestamp: new Date().toISOString(),
          isError: true,
        }
      }

      setConversations(prev =>
        prev.map(c =>
          c.id === targetConvId
            ? {
                ...c,
                messages: [...c.messages, assistantMsg],
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      )
    } catch {
      const errorMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'A network error occurred. Please try again.',
        timestamp: new Date().toISOString(),
        isError: true,
      }
      setConversations(prev =>
        prev.map(c =>
          c.id === targetConvId
            ? {
                ...c,
                messages: [...c.messages, errorMsg],
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      )
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [inputValue, loading, sampleMode, currentConvId, conversations])

  // Handle follow-up suggestion click
  const handleFollowUp = useCallback((text: string) => {
    if (sampleMode) return
    handleSend(text)
  }, [sampleMode, handleSend])

  // Handle textarea key down
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Auto-resize textarea
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value)
    const el = e.target
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 160) + 'px'
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen h-screen bg-background text-foreground flex overflow-hidden">
        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/20 z-30 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={cn(
            'flex flex-col border-r border-border bg-secondary/30 transition-all duration-300 z-40',
            'fixed md:relative h-full',
            sidebarOpen ? 'w-72 translate-x-0' : 'w-0 -translate-x-72 md:w-0 md:-translate-x-72'
          )}
        >
          <div className="flex-1 flex flex-col min-h-0 w-72">
            {/* Sidebar header */}
            <div className="px-5 py-5 flex items-center justify-between border-b border-border">
              <h1 className="text-sm font-medium tracking-widest uppercase font-serif">Recommend</h1>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1 hover:text-primary transition-colors md:hidden"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            {/* New chat button */}
            <div className="px-4 py-3">
              <Button
                onClick={createNewConversation}
                variant="outline"
                className="w-full justify-start gap-2 text-xs tracking-wider uppercase h-9"
                disabled={sampleMode}
              >
                <FiPlus className="w-3.5 h-3.5" />
                New Conversation
              </Button>
            </div>

            {/* Conversation list */}
            <ScrollArea className="flex-1 min-h-0">
              <div className="px-3 py-1 space-y-0.5">
                {displayConversations.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6 tracking-wider">No conversations yet</p>
                ) : (
                  displayConversations.map(conv => (
                    <div
                      key={conv.id}
                      onClick={() => selectConversation(conv.id)}
                      className={cn(
                        'group flex items-center justify-between px-3 py-2.5 cursor-pointer transition-colors',
                        currentConvId === conv.id
                          ? 'bg-secondary border border-border'
                          : 'hover:bg-secondary/60'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs truncate tracking-wider">{conv.title}</p>
                        <p className="text-[10px] text-muted-foreground tracking-wider mt-0.5">
                          {formatConvTimestamp(conv.updatedAt)}
                        </p>
                      </div>
                      {!sampleMode && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteConversation(conv.id)
                          }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 ml-2"
                        >
                          <FiTrash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>

            {/* Knowledge Base Section */}
            <KnowledgeBaseSection />

            {/* Agent Status */}
            <AgentStatus active={activeAgentId !== null} />
          </div>
        </aside>

        {/* Main chat area */}
        <main className="flex-1 flex flex-col min-w-0 h-full">
          {/* Top bar */}
          <header className="flex items-center justify-between px-5 py-3 border-b border-border bg-card/50">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className={cn('p-1.5 hover:text-primary transition-colors', sidebarOpen && 'md:hidden')}
              >
                <FiMenu className="w-4 h-4" />
              </button>
              <div>
                <h2 className="text-sm font-medium tracking-widest uppercase font-serif">
                  {currentConv?.title ?? 'Product Recommendations'}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Label htmlFor="sample-toggle" className="text-[10px] uppercase tracking-widest text-muted-foreground cursor-pointer">
                Sample Data
              </Label>
              <Switch
                id="sample-toggle"
                checked={sampleMode}
                onCheckedChange={(checked) => {
                  setSampleMode(checked)
                  if (!checked) {
                    // Restore real conversation selection
                    if (conversations.length > 0) {
                      setCurrentConvId(conversations[0].id)
                    } else {
                      setCurrentConvId(null)
                    }
                  }
                }}
              />
            </div>
          </header>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto min-h-0">
            {currentMessages.length === 0 ? (
              /* Welcome state */
              <div className="h-full flex items-center justify-center px-6">
                <div className="text-center max-w-lg">
                  <FiMessageSquare className="w-8 h-8 text-primary mx-auto mb-6" />
                  <h2 className="text-2xl font-medium tracking-wider font-serif mb-3">
                    What can I help you find?
                  </h2>
                  <p className="text-sm text-muted-foreground tracking-wider leading-relaxed mb-8">
                    Describe your needs and I will recommend the perfect products for you
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {SUGGESTED_PROMPTS.map((prompt, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          if (!sampleMode) {
                            setInputValue(prompt)
                            textareaRef.current?.focus()
                          }
                        }}
                        className="border border-border px-4 py-2 text-xs tracking-wider text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Message thread */
              <div className="py-4">
                {currentMessages.map(msg => (
                  <ChatMessage
                    key={msg.id}
                    message={msg}
                    onFollowUp={handleFollowUp}
                  />
                ))}
                {loading && <TypingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input bar */}
          <div className="border-t border-border bg-card/50 px-5 py-4">
            <div className="max-w-3xl mx-auto flex items-end gap-3">
              <div className="flex-1 relative">
                <Textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={handleTextareaChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Describe what you are looking for..."
                  disabled={loading || sampleMode}
                  rows={1}
                  className="resize-none text-sm tracking-wider bg-background min-h-[40px] max-h-[160px] py-2.5 pr-12"
                />
              </div>
              <Button
                onClick={() => handleSend()}
                disabled={loading || !inputValue.trim() || sampleMode}
                size="sm"
                className="h-10 w-10 p-0 flex-shrink-0"
              >
                {loading ? (
                  <FiLoader className="w-4 h-4 animate-spin" />
                ) : (
                  <FiSend className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
