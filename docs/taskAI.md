# DermaHealth — Calibrated Longitudinal Lesion Measurement & Advanced 3D Reconstruction

## Role and Engineering Standard

Act as a **Principal Software Architect, Senior Medical AI/Computer Vision Engineer, Medical Image Processing Specialist, 3D Reconstruction Engineer, and Full-Stack Technical Lead**.

You are responsible for extending the existing DermaHealth application into a reliable, research-oriented dermatological lesion measurement and longitudinal visualization system.

Work with the mindset of a senior engineer responsible for a real medical software codebase—not a prototype generator.

Your objective is to implement both development phases described below, integrating them into the existing application while preserving its architecture, data integrity, security, and current functionality.

Do not produce a superficial UI mockup, disconnected demo, or implementation that merely appears medically accurate.

The system must distinguish between:

- Directly observed image data
- Calibrated 2D measurements
- Estimated 2.5D geometry
- Reconstructed 3D geometry
- AI-generated or interpolated geometry
- Clinically validated measurements

Never present one category as another.

---

# 1. Mandatory Repository Investigation

Before modifying any code:

1. Inspect the complete repository structure.
2. Read all applicable:
   - `AGENTS.md`
   - Project architecture documentation
   - AI memory and handoff files
   - Existing feature documentation
   - Development and deployment instructions
3. Inspect the existing lesion reconstruction implementation and its report:
   - `lesion-3d-reconstruction.md`
4. Review the current implementation of:
   - Image upload and validation
   - SAM 2.1 Small segmentation
   - Depth Anything V2 Small
   - Existing 2.5D reconstruction pipeline
   - Three.js viewer
   - Camera and viewing-state persistence
   - Clinical visit association
   - Existing longitudinal comparison workflow
   - ArUco calibration implementation
   - Measurement and result persistence
   - Backend APIs, database models, migrations, and authorization
   - Frontend routing, components, state management, and design conventions
5. Review the current feature flag:
   - `derma_timeline_3d_reconstruction`
6. Identify existing technical limitations and unfinished work.

Do not assume the architecture from documentation alone. Verify it against the actual source code.

## Repository Safety

The repository may contain uncommitted changes belonging to other contributors.

- Inspect `git status` and existing diffs before editing.
- Preserve all unrelated modifications.
- Never reset, clean, stash, overwrite, or discard another contributor's work.
- Do not blindly replace files that contain mixed ownership changes.
- Do not commit, merge, deploy, or push unless explicitly authorized.
- Avoid unnecessary changes to existing package manifests and lockfiles.
- Keep the implementation incremental and compatible with the existing application.

---

# 2. Agent Skills and Technical Research

Before implementation, investigate relevant GitHub Agent Skills and project-level engineering workflows.

Search for skills covering:

- Medical computer vision
- Dermatological image analysis
- Image segmentation and mask refinement
- Image calibration and metric measurement
- Computer vision geometry
- Photogrammetry and multi-view reconstruction
- Depth estimation and surface reconstruction
- Mesh processing and topology
- Three.js / React Three Fiber
- Medical data security and privacy
- Backend architecture and asynchronous processing
- Database migrations and data integrity
- Frontend architecture and UI/UX
- Automated testing and quality assurance
- Security auditing and code review

## Skill Selection Rules

For every candidate skill:

1. Verify its official repository and maintainer.
2. Inspect the complete `SKILL.md`.
3. Review supporting scripts and referenced resources.
4. Check its license and maintenance status.
5. Assess compatibility with the current repository and environment.
6. Determine whether it provides a concrete improvement over existing project workflows.

Prefer verified, relevant, project-level skills.

Do not install skills merely to satisfy a checklist.

Do not blindly execute remote scripts or modify global agent configuration.

If an existing skill is unsuitable, document why and continue using established engineering practices.

Record the skills actually reviewed, installed, or used, including repository links and reasons.

---

# 3. Overall Feature Objective

Implement two integrated development phases.

## Phase 1 — Standardized Capture, Calibration, and Longitudinal 2D Measurement

Create a reproducible image-based measurement workflow using the existing DermaHealth calibration marker and lesion segmentation system.

The primary objective is to measure the visible lesion consistently across clinical visits.

The system must support:

- A baseline photograph
- One or more follow-up photographs
- Known-size ArUco calibration markers
- Automatic image calibration
- AI-assisted lesion segmentation
- Clinician-reviewed mask correction
- Calibrated lesion area
- Length and width measurements
- Measurement quality and uncertainty metadata
- Longitudinal comparison
- Measurement history and progression visualization

## Phase 2 — Advanced 2.5D/3D Surface Reconstruction and Geometric Comparison

Extend the existing reconstruction pipeline to support more meaningful surface analysis.

The system should:

- Preserve the original lesion texture
- Produce reusable textured 3D or explicitly labeled 2.5D assets
- Support calibrated surface geometry where technically justified
- Calculate mesh surface area when valid
- Investigate lesion depression/elevation measurement
- Investigate reference-surface estimation
- Support synchronized baseline/follow-up model comparison
- Provide geometry quality metadata and uncertainty
- Avoid unsupported physical depth or volume claims

Both phases must integrate into the existing DermaHealth clinical visit workflow.

---

# 4. Phase 1 — Standardized Clinical Image Capture

Implement a reusable capture protocol for baseline and follow-up images.

## 4.1 Capture Guidance

The frontend should guide users to:

- Place the DermaHealth ArUco measurement marker near the lesion.
- Keep the marker as close as practical to the lesion.
- Place the marker and lesion on approximately the same surface plane.
- Avoid significant perspective distortion.
- Capture the image as close to perpendicular to the skin as practical.
- Maintain consistent lighting.
- Avoid excessive glare, shadows, blur, and overexposure.
- Avoid digital zoom and unnecessary image resizing.
- Capture the same anatomical region during follow-up.

Provide visual instructions and useful quality feedback.

Do not require a technically perfect image without explaining how the user can correct it.

## 4.2 Marker Detection and Calibration

Inspect and improve the existing ArUco calibration implementation.

Requirements:

- Detect the expected marker reliably.
- Verify the marker identity and known physical dimensions.
- Validate marker visibility and corner detection.
- Calculate pixel-to-millimeter scale.
- Store calibration parameters with the clinical visit.
- Record marker size, detection confidence, calibration method, and image quality.
- Reject or flag unreliable calibration.
- Handle missing, partially visible, distorted, or incorrectly sized markers.
- Detect incompatible calibration between visits.

Never silently assume that an image is calibrated.

Never convert pixels to millimeters using an arbitrary scale.

The existing 20 mm marker may be used as the known reference only when its dimensions and detection are verified.

## 4.3 Perspective and Surface Limitations

A single planar marker provides a local scale reference.

It does not automatically correct:

- Significant perspective distortion
- Curved skin surfaces
- Marker-to-lesion depth differences
- Lens distortion
- Camera movement
- Non-planar anatomy

Investigate whether perspective correction or local geometric compensation is justified.

Do not claim that a single marker provides perfect metric calibration over an arbitrarily curved skin surface.

When calibration quality is insufficient, clearly downgrade the result to pixel-based or relative measurement.

---

# 5. Phase 1 — Segmentation and Clinician Review

Reuse the existing segmentation pipeline wherever appropriate.

Current implementation includes:

- SAM 2.1 Small
- Interactive segmentation
- Foreground/background correction
- Editable lesion masks

Improve the workflow without unnecessarily replacing working functionality.

Requirements:

- Preserve the original photograph.
- Generate and store the segmentation mask separately.
- Preserve the relationship between source image, mask, model version, and clinical visit.
- Allow the clinician to inspect and correct the mask.
- Ensure measurements are calculated from the accepted mask.
- Recalculate measurements after mask correction.
- Display the segmentation boundary clearly.
- Provide a confidence or quality indicator when supported.
- Avoid presenting segmentation confidence as diagnostic confidence.

The accepted mask must be versioned or traceable.

Do not overwrite the original clinical image.

---

# 6. Phase 1 — Calibrated 2D Measurement Engine

Implement a reusable, testable measurement service.

## 6.1 Required Measurements

When calibration is valid, support:

- Lesion projected area in cm²
- Maximum lesion length in cm
- Maximum lesion width in cm
- Optional perimeter in cm
- Optional equivalent diameter
- Relative change compared with baseline

When calibration is unavailable or invalid, provide pixel-based measurements only.

Clearly label the measurement units and calibration status.

## 6.2 Area Calculation

Calculate lesion area from the accepted binary mask and verified image calibration.

Use a technically appropriate method based on the marker geometry and image transformation.

For a simple validated local scale:

`area_cm2 = lesion_pixel_area / pixels_per_cm_squared`

For a perspective-corrected image, calculate area in the corrected coordinate system.

Do not assume that a single global pixel scale remains accurate over a strongly curved or perspective-distorted surface.

## 6.3 Length and Width

Calculate:

- Maximum lesion dimension
- Minimum orthogonal dimension or an appropriate width estimate
- Optional oriented bounding-box dimensions

Use a consistent algorithm across visits.

Document the definition of each measurement.

Do not use arbitrary bounding-box dimensions without explaining what they represent.

## 6.4 Measurement Quality

Store relevant metadata:

- Source image identifier
- Accepted mask identifier/version
- Calibration marker identifier
- Known marker dimensions
- Pixel-to-metric transformation
- Calibration confidence or quality status
- Image capture quality
- Measurement method and version
- Processing timestamp
- Measurement units
- Known limitations

If uncertainty can be defensibly estimated, store it.

Do not invent uncertainty values or confidence percentages.

---

# 7. Phase 1 — Longitudinal Progression Calculation

Implement safe, transparent comparison between baseline and follow-up measurements.

For comparable measurements:

`absolute_change = baseline_value - current_value`

`percentage_reduction = ((baseline_value - current_value) / baseline_value) * 100`

Handle:

- Zero baseline values
- Missing measurements
- Invalid calibration
- Different measurement units
- Incompatible image transformations
- Invalid masks
- Missing baseline
- Multiple follow-up visits
- Changes in measurement algorithms

Do not calculate misleading percentages when the values are not comparable.

Clearly distinguish:

- Absolute area reduction
- Relative area reduction
- Change in maximum length
- Change in maximum width
- Estimated geometric progression
- Clinical assessment

A reduction in image-measured area does not prove clinical recovery.

Do not automatically generate a medical diagnosis or claim that a patient has recovered.

---

# 8. Phase 1 — Frontend Experience

Upgrade the existing patient Progress page and relevant clinician interfaces.

Do not create a separate disconnected application.

## Required UI

Provide a polished, professional medical research interface containing:

### Capture Workflow

- Baseline image upload
- Follow-up image upload
- Capture date/time
- Calibration marker guidance
- Image quality validation
- Calibration status
- Segmentation review
- Mask correction
- Measurement confirmation

### Comparison Workflow

- Baseline and follow-up photographs
- Baseline and follow-up segmentation masks
- Side-by-side comparison
- Optional synchronized image zoom
- Optional aligned overlay or ghost overlay
- Clear calibration compatibility status
- Measurement summary
- Absolute and percentage changes

### Measurement Dashboard

Display:

- Baseline area
- Current area
- Absolute area change
- Percentage reduction/increase
- Length and width
- Measurement quality
- Calibration status
- Measurement history
- A longitudinal progression chart

Use clear, professional Vietnamese UI labels consistent with the existing application.

Avoid exaggerated animations, decorative effects, or misleading green recovery indicators.

The interface must remain usable on ordinary desktop hardware and responsive screens.

---

# 9. Phase 2 — Advanced Surface Reconstruction

Extend the existing pipeline rather than replacing it unnecessarily.

Current methods include:

- SAM 2.1 Small
- Depth Anything V2 Small
- Existing 2.5D mesh generation
- Three.js interactive viewer

## 9.1 Geometry Classification

Every generated model must identify its geometry category:

1. Image-derived 2.5D surface
2. Calibrated 2.5D surface
3. Multi-view reconstructed geometry
4. AI-inferred or generative geometry

Do not describe an estimated depth map as a true 3D scan.

Do not claim that Depth Anything produces absolute metric depth by default.

## 9.2 Texture Preservation

Maintain high-quality texture mapping.

Requirements:

- Preserve source image detail.
- Avoid unnecessary texture downscaling.
- Avoid severe stretching.
- Preserve the original photograph independently.
- Maintain segmentation alignment.
- Support close-up inspection.
- Identify interpolated or AI-estimated regions.
- Keep geometry and texture metadata traceable.

## 9.3 Scale-Aware Geometry

Investigate whether the existing ArUco calibration can support metric surface reconstruction.

Determine:

- Whether depth values can be meaningfully scaled.
- Whether camera intrinsics are available.
- Whether surface geometry is stable across images.
- Whether marker-based scale is sufficient.
- Whether a standardized multi-view capture protocol is required.
- Whether existing mesh coordinates can be normalized across visits.

Do not apply arbitrary scale factors to a depth map and call the result metric 3D.

If metric reconstruction is not defensible, retain the existing 2.5D representation and label it accurately.

---

# 10. Phase 2 — Surface Area and Lesion Geometry

Investigate the following measurements.

## 10.1 Mesh Surface Area

Calculate surface area from the lesion mesh only when:

- The mesh is valid.
- The coordinate system is understood.
- Scale is defensible.
- The lesion region is correctly isolated.
- Mesh artifacts do not invalidate the result.

Distinguish:

- Projected 2D area
- Estimated 2.5D surface area
- Reconstructed 3D surface area

Do not present these values as interchangeable.

## 10.2 Reference Surface Estimation

Investigate a defensible method for estimating the surrounding healthy skin surface.

Potential approaches:

- Local surface fitting
- Smooth interpolation across the lesion boundary
- Robust geometric fitting
- Surface-normal estimation
- Mesh-based reference reconstruction

The method must account for the local anatomy and avoid excessive smoothing or artificial geometry.

## 10.3 Lesion Depression or Elevation

If technically justified, investigate:

- Maximum relative depth/elevation
- Mean relative depth/elevation
- Depth distribution
- Estimated depression volume
- Estimated elevation volume

A valid measurement requires a reference surface and a defensible metric coordinate system.

If the existing monocular depth model cannot support reliable physical depth, do not expose the value as millimeters.

Instead, provide a clearly labeled relative or normalized visualization.

## 10.4 Geometry Validation

Implement checks for:

- Invalid vertices
- Degenerate triangles
- Mesh holes
- Non-manifold geometry
- Excessive smoothing
- Texture distortion
- Scale inconsistency
- Reconstruction failure

Do not fabricate geometry quality scores.

---

# 11. Phase 2 — Longitudinal 3D Comparison

Each clinical visit must retain its own reconstruction.

Implement:

- Baseline 3D model
- Follow-up 3D model
- Synchronized rotation
- Synchronized zoom
- Camera-state persistence
- Side-by-side comparison
- Optional registered overlay
- Geometry metadata
- Reconstruction quality indicators

Investigate suitable registration methods.

Potential methods include:

- Feature-based alignment
- ICP
- Landmark-based alignment
- Surface registration

Do not compare raw mesh coordinates without checking coordinate-system compatibility.

Do not automatically apply ICP to unrelated or incompatible surfaces and present the result as reliable.

If registration quality is poor, fall back to side-by-side visualization.

Maintain separate persisted models for each visit.

Never overwrite the baseline model with a follow-up reconstruction.

---

# 12. Database, Backend, and Asset Architecture

Inspect the existing backend and database before introducing changes.

Follow existing conventions.

Reuse existing entities and relationships wherever appropriate.

Ensure the system can represent:

- Baseline and follow-up records
- Source photographs
- Segmentation masks
- Calibration metadata
- Measurement results
- Reconstruction assets
- Geometry type
- Reconstruction method/version
- Measurement algorithm/version
- Processing status
- Quality metadata
- Camera state
- Clinical visit association
- Asset provenance

Use appropriate database migrations.

Preserve immutable clinical records and original images.

Generated assets must remain traceable to their source images and processing configuration.

Use secure storage and authenticated access.

Do not expose unrestricted filesystem paths.

Ensure that patients, doctors, nurses, administrators, and other roles access only the resources permitted by the existing authorization model.

Do not bypass existing patient/visit ownership checks.

---

# 13. API and Processing Pipeline

Integrate with the existing API architecture.

A suitable conceptual workflow is:

`Capture → Validate → Calibrate → Segment → Review → Measure → Reconstruct → Compare → Persist`

Requirements:

- Validate file type and size.
- Validate image dimensions.
- Validate calibration marker.
- Handle invalid or missing images.
- Use asynchronous processing where appropriate.
- Avoid blocking normal API requests during heavy AI inference.
- Expose meaningful job status.
- Support retries and failure recovery.
- Clean up temporary files safely.
- Preserve source assets.
- Enforce authorization for all image and model endpoints.

Review existing API errors related to deleting lesion records or immutable image records.

Do not modify immutable medical-record tables merely to make a delete operation succeed.

Implement the correct domain behavior according to existing data-integrity rules.

Return meaningful business errors instead of generic HTTP 500 responses when the operation is invalid.

---

# 14. Security and Medical Data Integrity

This feature processes sensitive medical photographs.

Review:

- Authentication
- Authorization
- Patient ownership
- Clinical visit ownership
- Upload validation
- Storage permissions
- Asset download endpoints
- Temporary file handling
- Logging
- Error messages
- Data retention
- Deletion semantics
- Auditability

Never expose patient images or generated 3D models to unauthorized users.

Do not log unnecessary medical image data or sensitive patient information.

Do not weaken security controls to simplify the implementation.

---

# 15. Testing and Evaluation

Implement meaningful automated tests.

## Phase 1 Tests

Test:

- ArUco marker detection
- Marker size validation
- Calibration calculations
- Perspective correction
- Invalid calibration
- Mask area calculations
- Length and width calculations
- Unit conversions
- Percentage change
- Zero baseline
- Missing measurements
- Incompatible calibration
- Invalid image quality
- Manual mask correction
- Baseline/follow-up persistence
- Unauthorized access

## Phase 2 Tests

Test:

- Mesh generation
- Mesh validity
- Texture mapping
- Scale normalization
- Surface-area calculations
- Reference-surface estimation
- Depth/volume calculation safeguards
- Registration quality
- Camera-state persistence
- Viewer integration
- Longitudinal model comparison

## Evaluation

Use available non-sensitive, legally usable images.

If no labeled dataset exists:

- Do not fabricate accuracy metrics.
- Do not claim clinical validation.
- Create appropriate synthetic fixtures for unit tests.
- Document the limitations of visual evaluation.
- Separate engineering tests from medical validation.

Run all relevant existing and newly added tests.

Run type checking, linting, frontend builds, backend tests, and API integration tests where supported.

Report the exact results.

Never claim a test passed unless it was actually executed.

---

# 16. Performance and Deployment

Inspect the existing deployment architecture.

Consider:

- CPU inference
- CUDA/GPU inference
- Model checkpoint management
- AI worker startup
- Memory usage
- Processing time
- Asset size
- Texture resolution
- Concurrent jobs
- Failure recovery

Do not assume GPU compatibility.

Verify the actual environment before selecting CUDA-specific configurations.

Keep model downloads reproducible.

Do not commit large model checkpoints unless explicitly required.

Document:

- Required dependencies
- Model download commands
- Environment variables
- AI worker startup
- Frontend/backend deployment order
- Feature flag behavior
- Rollback procedure

Preserve the existing feature flag:

`derma_timeline_3d_reconstruction`

Do not silently enable experimental metric depth or volume measurements in production.

---

# 17. Documentation

Create or update the appropriate project documentation.

Document:

1. Architecture and data flow
2. Phase 1 capture protocol
3. ArUco calibration method
4. Measurement algorithms
5. Segmentation workflow
6. Phase 2 reconstruction pipeline
7. Geometry classification
8. Surface-area and depth limitations
9. Database and API changes
10. Model and dependency licenses
11. Agent Skills reviewed and used
12. Setup and execution instructions
13. Testing results
14. Deployment instructions
15. Known limitations
16. Remaining research work

Keep the documentation consistent with the actual implementation.

Do not claim features are complete when they are only planned.

---

# 18. Implementation Strategy

Work incrementally.

### Step 1 — Audit

Inspect the repository, existing implementation, current state, and uncommitted changes.

### Step 2 — Research

Review relevant Agent Skills, scientific methods, libraries, and model limitations.

### Step 3 — Architecture

Define the data model, measurement pipeline, calibration workflow, and reconstruction boundaries.

### Step 4 — Phase 1 Implementation

Implement standardized capture, calibration, segmentation review, calibrated measurements, and longitudinal comparison.

### Step 5 — Phase 2 Implementation

Improve the existing 2.5D/3D pipeline, geometry metadata, mesh analysis, and synchronized model comparison.

### Step 6 — Integration

Integrate the feature into existing patient and clinician workflows.

### Step 7 — Validation

Run automated tests, builds, API checks, and available visual verification.

### Step 8 — Documentation

Update implementation and deployment documentation.

### Step 9 — Final Review

Inspect all changes, ensure no unrelated modifications were included, and report the final state.

Do not stop after creating a plan or writing isolated code snippets.

Implement the feature end-to-end to the extent supported by the repository and environment.

---

# 19. Final Deliverables

Provide a concise but technically complete report containing:

1. Repository investigation findings
2. Existing implementation reused
3. Final architecture
4. Phase 1 implementation details
5. Phase 2 implementation details
6. Calibration and measurement methodology
7. Geometry and reconstruction methodology
8. Database and API changes
9. Frontend workflow and UI changes
10. Agent Skills reviewed and used
11. Dependencies and licenses
12. Tests actually executed and results
13. GPU/CPU compatibility findings
14. Security and authorization review
15. Deployment and rollback instructions
16. Known limitations
17. Remaining work
18. Files changed

Clearly distinguish:

- Implemented
- Tested
- Partially implemented
- Not tested
- Blocked by environment
- Research-only

Do not fabricate results or overstate medical accuracy.

---

# Final Engineering Principles

- Preserve existing functionality.
- Respect immutable medical records.
- Preserve all unrelated contributor changes.
- Prefer verified measurements over visually impressive but unreliable metrics.
- Prefer modular, maintainable architecture over unnecessary abstraction.
- Do not invent clinical measurements.
- Do not claim monocular depth is absolute metric depth.
- Do not claim 2.5D reconstruction is a true medical scan.
- Do not claim clinical validation without evidence.
- Do not commit, merge, deploy, or push without authorization.

**Act as a senior engineer: inspect the real system, make evidence-based decisions, implement carefully, validate thoroughly, and report honestly.**