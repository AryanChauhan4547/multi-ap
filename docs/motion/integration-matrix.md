# OmniAI Studio — 100-Animation Integration & Verification Matrix

Generated: 2026-12-07T04:31:43.904Z
Verified in Chromium: 100 / 100 (missing: 0)
Reduced-motion static enforcement: PASS (50/50 static under prefers-reduced-motion: reduce)
Mobile 390x844 horizontal overflow: 0px

| # | Name | Category | Component | Live Observed Routes | Trigger | Perf Tier | Status |
|---|---|---|---|---|---|---|---|
| 01 | Glass Shatter | `original` | `GlassShatter` | `/` | click / workspace transition | `heavy-canvas-2d` | **verified** |
| 02 | Silk Page | `original` | `SilkPage` | `/, /workspace, /workspace/ai-studio` | pointermove + ambient cloth drift (viewport-gated) | `heavy-canvas-2d` | **verified** |
| 03 | Flashlight Mode | `original` | `FlashlightMode` | `/, /workspace` | pointermove / arrow keys | `light-css` | **verified** |
| 04 | Pour Scroll | `original` | `PourScroll` | `/, /workspace` | native scroll | `heavy-canvas-2d` | **verified** |
| 05 | Pond Ripple | `original` | `PondRipple` | `/, /workspace/media?tab=image-gen` | pointermove / pointerdown | `heavy-canvas-2d` | **verified** |
| 06 | Photo Trail | `original` | `PhotoTrail` | `/, /workspace/projects` | pointermove distance threshold | `medium-dom-gsap` | **verified** |
| 07 | Sunset Scroll | `original` | `SunsetScroll` | `/, /workspace` | native scroll | `light-css` | **verified** |
| 08 | Follow Text | `original` | `FollowText` | `/, /workspace, /workspace/ai-studio` | pointermove proximity | `medium-dom-gsap` | **verified** |
| 09 | Book Flip | `original` | `BookFlip` | `/` | click next/prev / ArrowLeft / ArrowRight | `light-css` | **verified** |
| 10 | Liquid Glass | `original` | `LiquidGlass` | `/, /workspace` | persistent material + subtle pointer rim shift | `light-css` | **verified** |
| 11 | Curtain Reveal | `transition` | `CurtainReveal` | `/` | activeKey change / tab switch | `medium-dom-gsap` | **verified** |
| 12 | 3D Cube Transition | `transition` | `Cube3DTransition` | `/workspace` | face index change / button click | `medium-dom-gsap` | **verified** |
| 13 | Pixel Dissolve | `transition` | `PixelDissolve` | `/workspace/media?tab=image-gen` | preview key change | `heavy-canvas-2d` | **verified** |
| 14 | Liquid Morph Transition | `transition` | `LiquidMorphTransition` | `/workspace/ai-studio` | scene index change | `medium-dom-gsap` | **verified** |
| 15 | Masked Window Reveal | `transition` | `MaskedWindowReveal` | `/` | mount / open state / intersection | `light-css` | **verified** |
| 16 | Circular Iris Transition | `transition` | `CircularIrisTransition` | `/workspace/media?tab=image-gen` | click trigger coordinates | `light-css` | **verified** |
| 17 | Paper Fold Transition | `transition` | `PaperFoldTransition` | `/workspace/research` | open toggle / document selection | `light-css` | **verified** |
| 18 | Perspective Zoom Transition | `transition` | `PerspectiveZoomTransition` | `/workspace/projects` | activeKey change / open | `light-css` | **verified** |
| 19 | Shared Element Morph | `transition` | `SharedElementMorph` | `/workspace/media?tab=image-gen` | item selection click | `medium-dom-gsap` | **verified** |
| 20 | Horizontal Panel Wipe | `transition` | `HorizontalPanelWipe` | `/workspace/ai-studio` | subview tab / step change | `light-css` | **verified** |
| 21 | Magnetic Buttons | `cursor-physics` | `MagneticButton` | `/` | pointermove / pointerleave | `light-css` | **verified** |
| 22 | Elastic Cursor | `cursor-physics` | `ElasticCursor` | `/` | pointermove inside scoped surface | `light-css` | **verified** |
| 23 | Cursor Inertia | `cursor-physics` | `CursorInertia` | `/` | pointermove | `light-css` | **verified** |
| 24 | Gooey Cursor Trail | `cursor-physics` | `GooeyCursorTrail` | `/` | pointermove inside bounded stage | `medium-dom-gsap` | **verified** |
| 25 | Particle Attraction | `cursor-physics` | `ParticleAttraction` | `/` | pointermove | `heavy-canvas-2d` | **verified** |
| 26 | Repulsion Field | `cursor-physics` | `RepulsionField` | `/` | pointermove | `heavy-canvas-2d` | **verified** |
| 27 | Spring Physics | `cursor-physics` | `SpringPhysicsCard` | `/workspace` | pointerdown / drag / release | `light-css` | **verified** |
| 28 | Cursor Image Lens | `cursor-physics` | `CursorImageLens` | `/workspace/media?tab=image-gen` | pointermove over image | `light-css` | **verified** |
| 29 | Interactive Gravity Field | `cursor-physics` | `GravityField` | `/` | pointermove / pointerdown gravity boost | `heavy-canvas-2d` | **verified** |
| 30 | Cursor Momentum Tilt | `cursor-physics` | `CursorMomentumTilt` | `/` | pointermove / pointerleave | `light-css` | **verified** |
| 31 | Multi-layer Parallax | `scroll` | `MultiLayerParallax` | `/` | native scroll | `medium-dom-gsap` | **verified** |
| 32 | 3D Card Stacking | `scroll` | `CardStack3D` | `/` | native scroll | `light-css` | **verified** |
| 33 | Horizontal Scroll Gallery | `scroll` | `HorizontalScrollGallery` | `/workspace/media?tab=image-gen` | native scroll / horizontal drag / arrow buttons | `light-css` | **verified** |
| 34 | Scroll-driven Camera | `scroll` | `ScrollDrivenCamera` | `/` | native scroll | `heavy-canvas-2d` | **verified** |
| 35 | Scroll-controlled Video | `scroll` | `ScrollControlledVideo` | `/` | native scroll | `medium-dom-gsap` | **verified** |
| 36 | Elastic Scroll Grid | `scroll` | `ElasticScrollGrid` | `/workspace/media?tab=image-gen` | scroll velocity | `light-css` | **verified** |
| 37 | Sticky Chapter Reveal | `scroll` | `StickyChapterReveal` | `/` | IntersectionObserver chapter focus | `light-css` | **verified** |
| 38 | Scroll-driven SVG Drawing | `scroll` | `ScrollSvgDraw` | `/` | native scroll | `light-css` | **verified** |
| 39 | Radial Scroll Carousel | `scroll` | `RadialScrollCarousel` | `/` | native scroll / click item | `light-css` | **verified** |
| 40 | Scroll-driven Zoom Tunnel | `scroll` | `ScrollZoomTunnel` | `/` | native scroll | `light-css` | **verified** |
| 41 | Masked Text Reveal | `typography` | `MaskedTextReveal` | `/, /auth/signin` | viewport intersection / mount | `light-css` | **verified** |
| 42 | Character Stagger | `typography` | `CharacterStagger` | `/, /workspace/ai-studio` | viewport intersection | `medium-dom-gsap` | **verified** |
| 43 | Word Cascade | `typography` | `WordCascade` | `/` | viewport intersection | `light-css` | **verified** |
| 44 | Text Scramble | `typography` | `TextScramble` | `/` | pointerenter / mount | `light-css` | **verified** |
| 45 | Rolling Text | `typography` | `RollingText` | `/` | hover / focus-visible | `light-css` | **verified** |
| 46 | Wave Typography | `typography` | `WaveTypography` | `/` | hover / viewport visibility | `medium-dom-gsap` | **verified** |
| 47 | Variable Font Morph | `typography` | `VariableFontMorph` | `/` | pointermove proximity | `light-css` | **verified** |
| 48 | Text Outline Drawing | `typography` | `TextOutlineDraw` | `/, /auth/signin` | viewport intersection | `light-css` | **verified** |
| 49 | Radial Text Marquee | `typography` | `RadialTextMarquee` | `/` | continuous viewport-gated rotation + hover slow | `light-css` | **verified** |
| 50 | Perspective Text Rotation | `typography` | `PerspectiveTextRotation` | `/` | timed interval / click cycle | `light-css` | **verified** |
| 51 | 3D Orbit System | `webgl-visual` | `OrbitSystem3D` | `/` | viewport visibility + pointer orbit drag | `heavy-webgl-gpu` | **verified** |
| 52 | Fluid Shader Distortion | `webgl-visual` | `FluidShaderDistortion` | `/` | pointermove + ambient flow | `heavy-webgl-gpu` | **verified** |
| 53 | Interactive Particle Cloud | `webgl-visual` | `InteractiveParticleCloud` | `/` | pointermove + viewport visibility | `heavy-webgl-gpu` | **verified** |
| 54 | Procedural Fabric Waves | `webgl-visual` | `ProceduralFabricWaves` | `/workspace` | viewport visibility + pointer ripple | `heavy-webgl-gpu` | **verified** |
| 55 | Optical Refraction Lens | `webgl-visual` | `OpticalRefractionLens` | `/` | pointermove | `heavy-webgl-gpu` | **verified** |
| 56 | Dynamic Caustic Lighting | `webgl-visual` | `DynamicCausticLighting` | `/` | viewport visibility | `heavy-webgl-gpu` | **verified** |
| 57 | GPU Smoke Simulation | `webgl-visual` | `GpuSmokeSimulation` | `/` | pointermove + viewport visibility | `heavy-webgl-gpu` | **verified** |
| 58 | Interactive Voxel Field | `webgl-visual` | `InteractiveVoxelField` | `/workspace/data-lab` | pointermove | `heavy-canvas-2d` | **verified** |
| 59 | Metaball Morphing | `webgl-visual` | `MetaballMorphing` | `/workspace/ai-studio` | viewport visibility + pointer attract | `heavy-webgl-gpu` | **verified** |
| 60 | Procedural Ink Diffusion | `webgl-visual` | `ProceduralInkDiffusion` | `/workspace/knowledge` | viewport intersection / click trigger | `heavy-webgl-gpu` | **verified** |
| 61 | Infinite Draggable Gallery | `gallery` | `InfiniteDraggableGallery` | `/` | pointer drag / arrow keys | `medium-dom-gsap` | **verified** |
| 62 | Image Displacement Reveal | `gallery` | `ImageDisplacementReveal` | `/` | viewport intersection / hover | `medium-dom-gsap` | **verified** |
| 63 | 3D Cover Flow | `gallery` | `CoverFlow3D` | `/workspace/media?tab=image-gen` | click / arrow keys | `light-css` | **verified** |
| 64 | Layered Image Slider | `gallery` | `LayeredImageSlider` | `/` | next/prev click / keyboard | `light-css` | **verified** |
| 65 | Masonry Layout Morph | `gallery` | `MasonryLayoutMorph` | `/workspace/media?tab=image-gen` | filter button click | `medium-dom-gsap` | **verified** |
| 66 | Image Accordion | `gallery` | `ImageAccordion` | `/` | hover / click / focus | `light-css` | **verified** |
| 67 | Filmstrip Motion | `gallery` | `FilmstripMotion` | `/workspace/media?tab=image-gen` | frame click / hover / arrow keys | `light-css` | **verified** |
| 68 | Image Lens Zoom | `gallery` | `ImageLensZoom` | `/workspace/media?tab=image-gen` | click zoom toggle / pointer pan | `light-css` | **verified** |
| 69 | Polaroid Scatter | `gallery` | `PolaroidScatter` | `/` | hover / click card | `light-css` | **verified** |
| 70 | Depth Tiles Carousel | `gallery` | `DepthTilesCarousel` | `/, /workspace/projects` | next/prev / drag | `light-css` | **verified** |
| 71 | Expanding Navigation | `navigation` | `ExpandingNavigation` | `/ (mobile), /workspace (mobile)` | toggle / hover | `light-css` | **verified** |
| 72 | Morphing Menu Icon | `navigation` | `MorphingMenuIcon` | `/ (mobile), /workspace (mobile)` | menu open/close click | `light-css` | **verified** |
| 73 | Elastic Tab Indicator | `navigation` | `ElasticTabIndicator` | `/workspace/ai-studio` | tab selection click / keyboard | `light-css` | **verified** |
| 74 | Staggered Dropdown | `navigation` | `StaggeredDropdown` | `/workspace/chat` | trigger click | `light-css` | **verified** |
| 75 | Sidebar Accordion Motion | `navigation` | `SidebarAccordionMotion` | `/workspace, /workspace/chat, /workspace/ai-studio, /workspace/research, /workspace/image, /workspace/media?tab=image-gen, /workspace/data-lab, /workspace/knowledge, /workspace/projects, /workspace/agents, /workspace/history, /workspace/usage, /workspace/premium, /workspace/settings, /admin` | group header click | `light-css` | **verified** |
| 76 | Command Palette Reveal | `navigation` | `CommandPaletteReveal` | `/workspace` | Cmd+K / Ctrl+K / trigger button | `light-css` | **verified** |
| 77 | Contextual Popover Morph | `navigation` | `ContextualPopoverMorph` | `/workspace/settings` | control click | `light-css` | **verified** |
| 78 | Dock Magnification | `navigation` | `DockMagnification` | `/workspace` | pointermove across dock | `light-css` | **verified** |
| 79 | Breadcrumb Slide Transition | `navigation` | `BreadcrumbSlideTransition` | `/workspace/chat, /workspace/ai-studio, /workspace/research, /workspace/image, /workspace/data-lab, /workspace/knowledge, /workspace/projects, /workspace/agents, /workspace/history, /workspace/usage, /workspace/premium, /workspace/settings` | route / path depth change | `light-css` | **verified** |
| 80 | Animated Segmented Control | `navigation` | `AnimatedSegmentedControl` | `/workspace/data-lab, /workspace/premium` | option click / arrow keys | `light-css` | **verified** |
| 81 | Streaming Text Reveal | `ai-workflow` | `StreamingTextReveal` | `/workspace/ai-studio` | real streaming token chunks | `light-css` | **verified** |
| 82 | Agent Activity Pulse | `ai-workflow` | `AgentActivityPulse` | `/workspace/agents` | active === true real agent state | `light-css` | **verified** |
| 83 | Workflow Signal Propagation | `ai-workflow` | `WorkflowSignalPropagation` | `/workspace/ai-studio` | running workflow step transition | `light-css` | **verified** |
| 84 | Node Connection Drawing | `ai-workflow` | `NodeConnectionDrawing` | `/workspace/ai-studio` | node connection added / updated | `light-css` | **verified** |
| 85 | Task Completion Morph | `ai-workflow` | `TaskCompletionMorph` | `/workspace/ai-studio` | completed state change | `light-css` | **verified** |
| 86 | Approval Gate Transition | `ai-workflow` | `ApprovalGateTransition` | `/workspace/ai-studio` | approve / reject action | `light-css` | **verified** |
| 87 | Model Selection Morph | `ai-workflow` | `ModelSelectionMorph` | `/workspace/chat` | selected model change | `light-css` | **verified** |
| 88 | Live Progress Ring | `ai-workflow` | `LiveProgressRing` | `/workspace/usage` | real measured progress value change | `light-css` | **verified** |
| 89 | Message Layout Transition | `ai-workflow` | `MessageLayoutTransition` | `/workspace/ai-studio` | new message mount | `light-css` | **verified** |
| 90 | Execution Timeline Animation | `ai-workflow` | `ExecutionTimelineAnimation` | `/workspace/ai-studio` | timeline items mount / update | `light-css` | **verified** |
| 91 | Animated Chart Morph | `app-interaction` | `AnimatedChartMorph` | `/workspace/data-lab` | dataset / filter change | `light-css` | **verified** |
| 92 | Data Flow Particles | `app-interaction` | `DataFlowParticles` | `/workspace/data-lab, /workspace/knowledge` | viewport visibility | `medium-dom-gsap` | **verified** |
| 93 | Drag-and-drop Inertia | `app-interaction` | `DragAndDropInertia` | `/workspace/ai-studio` | pointer drag & drop | `light-css` | **verified** |
| 94 | Expandable Detail Morph | `app-interaction` | `ExpandableDetailMorph` | `/workspace/knowledge` | expand/collapse click | `light-css` | **verified** |
| 95 | Skeleton-to-Content Transition | `app-interaction` | `SkeletonToContent` | `/workspace/knowledge` | loading === false transition | `light-css` | **verified** |
| 96 | Spatial Notification Stack | `app-interaction` | `SpatialNotificationStack` | `/workspace/settings` | notification push / hover / dismiss | `light-css` | **verified** |
| 97 | Interactive Comparison Slider | `app-interaction` | `InteractiveComparisonSlider` | `/` | pointer drag / ArrowLeft / ArrowRight | `light-css` | **verified** |
| 98 | Panel Resize Spring | `app-interaction` | `PanelResizeSpring` | `/workspace/ai-studio` | divider drag / double-click reset | `light-css` | **verified** |
| 99 | Animated Number Interpolation | `app-interaction` | `AnimatedNumber` | `/workspace, /workspace/data-lab, /workspace/history, /workspace/usage` | value change / viewport entry | `light-css` | **verified** |
| 100 | Success Checkmark Drawing | `app-interaction` | `SuccessCheckmarkDraw` | `/workspace/settings, /admin` | operation success state | `light-css` | **verified** |
