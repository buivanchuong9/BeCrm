# DermaHealth — AI Dermatology Image Segmentation & Interactive 3D Reconstruction

## Role

Act as a **Senior AI/Computer Vision Architect, Medical Image Processing Engineer, 3D Reconstruction Specialist, and Full-Stack Software Engineer**.

You are responsible for designing and implementing a production-minded research prototype inside the existing DermaHealth codebase.

Your task is not to create a superficial UI mockup or a static 3D placeholder. You must investigate the existing architecture, select technically appropriate open-source methods, implement a functional end-to-end pipeline, integrate it into the application, and verify the result.

Think like a senior engineer: prioritize correctness, maintainability, reproducibility, security, realistic technical constraints, and demonstrable results.

---

## 1. Project Context and Objective

DermaHealth is a dermatology-oriented application.

We want to introduce an AI-assisted feature for **visualizing and tracking fungal skin lesions, especially tinea corporis (ringworm), across multiple clinical visits**.

The intended research demonstration should provide an experience similar to the interactive 3D model viewer on Sketchfab:

Reference model:
https://sketchfab.com/3d-models/plaque-psoriasis-human-biology-2c7ebf2692f54c7aba2d888867d4e992

Do not download, extract, reproduce, or reuse the restricted Sketchfab model or its protected assets. Use it only as a visual and interaction reference.

The goal is to create our own reconstruction pipeline from user-provided images.

### Primary user workflow

1. A user opens a patient's lesion tracking record.
2. The user uploads **1–3 high-resolution photographs** of the same skin lesion.
3. The system validates the images and checks their quality.
4. AI identifies and segments the lesion region.
5. The user can review and manually correct the segmentation mask.
6. The system reconstructs a textured 3D visualization from the available images.
7. The user opens an interactive 3D viewer.
8. The user can rotate, zoom, pan, inspect surface details, and optionally toggle the mesh/wireframe.
9. The generated reconstruction is saved as a record associated with that clinical visit.
10. During a later visit, the user uploads new photographs and generates another reconstruction.
11. The application displays both visits and provides a visual comparison of lesion progression.

The primary purpose is a **research and educational demonstration**, not a clinically validated diagnostic or measurement device.

---

## 2. Mandatory Repository Investigation

Before writing code:

- Inspect the repository structure and existing `AGENTS.md`, project instructions, architecture documentation, and AI memory/handoff files.
- Identify the current frontend, backend, authentication, patient/visit data model, API conventions, upload/storage infrastructure, and deployment configuration.
- Review existing image-processing, AI, and file-upload functionality.
- Identify the correct place to integrate this feature without disrupting existing functionality.
- Inspect existing authentication and authorization rules.
- Review the current frontend package manager, scripts, coding conventions, and test infrastructure.
- Check whether an existing GPU-capable server or AI worker can be reused.

Do not create a parallel application or duplicate existing infrastructure.

Do not assume the repository structure. Discover it first.

Preserve unrelated changes made by other contributors. Do not overwrite, reset, or discard existing work.

---

## 3. AI Image Segmentation

Implement a real image segmentation workflow.

### Input

Support 1–3 photographs of the same lesion.

The input should be:

- High-resolution and sufficiently focused.
- Properly oriented.
- Validated for supported formats and file size.
- Checked for obvious blur, severe overexposure, underexposure, or insufficient lesion visibility.

### Segmentation requirements

The system should:

- Detect or segment the visible lesion region.
- Generate a binary or appropriately structured segmentation mask.
- Preserve the original photograph.
- Generate a transparent overlay showing the segmented boundary.
- Allow the user to inspect the segmentation result.
- Allow manual refinement when the automatic result is incorrect.
- Support mask correction through foreground/background clicks, brush, or another appropriate interaction.
- Store the final accepted mask separately from the original image.

Do not assume that a generic segmentation foundation model is automatically accurate for dermatological lesions.

Evaluate suitable approaches, including:

- MedSAM / MedSAM2
- SAM 2
- A task-specific segmentation model, if the repository contains suitable trained weights or datasets
- Other scientifically justified alternatives

Select the approach based on actual suitability, inference cost, deployment constraints, and licensing.

Do not silently claim that a model has been trained specifically for ringworm unless that is demonstrably true.

If the selected model is a general-purpose segmentation model, provide an interactive correction mechanism and clearly document its limitations.

---

## 4. Image-to-3D Reconstruction

This is the core feature.

The output must be an actual interactive 3D representation generated from the uploaded photographs, not merely a flat image placed on a rotating plane.

### Required visual result

The reconstruction should:

- Preserve the lesion's visible appearance.
- Preserve high-resolution texture details from the original photographs.
- Represent the surrounding skin surface.
- Approximate the visible lesion's surface shape and elevation.
- Support rotation around the model.
- Support close-up zooming.
- Allow inspection of the lesion boundary and texture.
- Export or persist a reusable 3D asset, preferably GLB/glTF where technically appropriate.

The result should visually resemble a textured dermatological surface model.

### Important technical distinction

Do not confuse these representations:

1. **2.5D reconstruction:** A textured surface with estimated depth derived from an image or depth map.
2. **Multi-view reconstruction:** A mesh reconstructed from multiple overlapping images with sufficient viewpoint variation.
3. **Generative 3D reconstruction:** A model inferred by an AI system, potentially including hallucinated or unobserved geometry.

Evaluate which approach is realistically achievable with 1–3 user photographs.

Do not promise accurate full 3D reconstruction from arbitrary close-up images.

If the input images do not provide enough geometric information, implement a credible textured 2.5D reconstruction as the baseline and clearly label the geometry as estimated.

For the research demo, visual quality and faithful texture preservation are important. The viewer should still provide a convincing 3D inspection experience.

### Reconstruction pipeline

Design a modular pipeline with clear stages, such as:

- Image preprocessing
- Image alignment or correspondence estimation, when applicable
- Lesion segmentation
- Background/skin region extraction
- Depth or surface-normal estimation
- Mesh generation
- Mesh cleanup and smoothing
- Texture projection or texture mapping
- Scale metadata assignment
- GLB/glTF export
- Reconstruction quality checks

Do not blindly apply every stage if the selected reconstruction method does not require it.

Choose appropriate open-source models and tools based on verified compatibility.

Potential technologies to investigate include:

- COLMAP / OpenMVS for genuine multi-view photogrammetry when the capture conditions support it
- Depth-estimation models for image-based surface reconstruction
- Mesh-processing libraries such as Open3D or trimesh
- Blender for optional mesh cleanup or conversion
- Three.js / React Three Fiber for frontend visualization

Do not add all these dependencies automatically. Select the smallest suitable stack.

### Texture quality

Texture preservation is critical.

The user must be able to zoom in and inspect the visible lesion details.

Requirements:

- Preserve original image resolution where practical.
- Avoid unnecessary texture downscaling.
- Use appropriate texture resolution and compression.
- Avoid stretching the lesion texture excessively.
- Avoid obvious seams or distorted texture projection.
- Preserve the original photograph as a separate reference.
- Clearly distinguish observed texture from AI-generated or interpolated regions.

Do not artificially invent clinical details and present them as observed facts.

---

## 5. Interactive 3D Viewer

Integrate a real 3D viewer into the existing DermaHealth frontend.

Use the existing frontend framework and conventions.

The viewer should provide:

- 360-degree rotation
- Smooth zoom in/out
- Pan
- Reset camera
- Fit model to viewport
- Toggle original texture / segmentation overlay, where appropriate
- Toggle mesh or wireframe
- Optional side-by-side comparison
- Loading and processing states
- Error and empty states
- Responsive layout
- Good performance on ordinary desktop hardware

Use a reusable viewer component.

Prefer GLB/glTF as the persisted interchange format if the selected reconstruction pipeline supports it.

The user must be able to zoom into the model similarly to the Sketchfab reference.

Do not implement a fake 3D viewer using CSS transforms on a flat image.

---

## 6. Persist Camera and Zoom State

The user may zoom deeply into a lesion during examination.

Save the viewer state for each clinical visit, including:

- Camera position
- Camera target
- Zoom or camera distance
- Rotation/orientation
- Selected model
- Optional crop or inspection region

When reopening a visit, restore the previous viewing state so the user can inspect the same area again.

However:

**Camera zoom is only a visualization parameter. It must never be treated as a physical lesion measurement.**

Do not calculate lesion shrinkage from the zoom ratio, viewport size, or camera distance.

---

## 7. Longitudinal Comparison Across Clinical Visits

Implement a visit-based comparison workflow.

Each reconstruction must belong to a specific patient and clinical visit.

The comparison interface should support:

- Selecting the previous visit and current visit
- Side-by-side 3D viewers
- Optional synchronized rotation and zoom
- Optional overlay or aligned comparison
- Displaying visit dates
- Displaying original photographs
- Displaying segmentation masks
- Displaying reconstruction quality metadata
- Showing available measurement values and their confidence/limitations

Where technically feasible, implement model or surface alignment before displaying a geometric difference.

Do not compare raw mesh coordinates unless the coordinate systems and scale have been normalized appropriately.

If registration is not reliable, use side-by-side visualization instead of misleading geometric overlays.

---

## 8. Measurement and Scale Calibration

The research prototype may provide estimated lesion measurements, but they must be implemented responsibly.

Potential metrics:

- Lesion length
- Lesion width
- Segmented 2D area
- Estimated surface area
- Estimated height or depth, only if the reconstruction supports it
- Estimated volume, only if a defensible method exists

### Calibration requirements

Investigate a practical calibration method, such as:

- A known-size reference marker placed near the lesion
- A standardized capture distance and scale
- A validated camera calibration workflow
- Another technically justified method

Store the calibration metadata with each visit.

If no physical scale reference is available, do not label pixel measurements as millimeters.

In that situation, provide:

- Pixel-based measurements
- Relative measurements
- Visual progression indicators

Clearly distinguish physical measurements from estimated or normalized values.

### Progress calculation

When comparable measurements exist, calculate relative change using a transparent formula.

For example:

`percentage_change = ((previous_value - current_value) / previous_value) * 100`

Handle zero values, missing measurements, invalid calibration, and inconsistent units safely.

Do not claim that a percentage reduction proves clinical recovery.

The interface should describe results as visual or quantitative progression estimates for research purposes.

---

## 9. Backend Architecture and Processing Jobs

Investigate the existing backend and implement the feature using its current architecture.

Prefer a modular processing service or worker if reconstruction is computationally expensive.

A suitable conceptual workflow is:

`Upload → Validate → Segment → Review → Reconstruct → Export → Persist → View`

Requirements:

- Validate file type and size.
- Use secure file storage.
- Avoid trusting user-supplied filenames.
- Enforce authentication and authorization.
- Associate every asset with the correct patient and visit.
- Prevent unauthorized access to medical images and generated models.
- Use background jobs when processing time requires it.
- Expose meaningful processing status.
- Support failure recovery and retries.
- Avoid blocking ordinary API requests during long reconstruction jobs.
- Clean up temporary files safely.
- Avoid leaking local filesystem paths or internal server details.

Do not expose AI worker internals or unrestricted file paths to the frontend.

---

## 10. Database and Asset Management

Inspect the existing database schema before proposing changes.

Implement the necessary entities or fields to represent:

- Reconstruction records
- Source photographs
- Segmentation masks
- Generated model assets
- Reconstruction status
- Reconstruction method/version
- Processing metadata
- Camera/view state
- Calibration metadata
- Measurement results
- Clinical visit association

Follow existing migration and ORM conventions.

Avoid unnecessary duplication of patient or visit data.

Use the existing storage infrastructure where appropriate.

Keep original photographs immutable unless the application already has an explicit image-editing workflow.

Generated assets must be traceable to their source images and processing configuration.

---

## 11. GitHub Skills and Open-Source Research

Before implementation, investigate whether relevant GitHub Agent Skills can improve the workflow.

Search for skills related to:

- Medical computer vision
- Image segmentation
- Photogrammetry
- 3D reconstruction
- Mesh processing
- Blender / GLB workflows
- Three.js / React Three Fiber
- AI backend architecture
- Security review
- Testing and code review

Use the Agent Skills open format where compatible.

Potential repositories to evaluate:

- https://github.com/skills-repos/agentskills
- https://github.com/bowang-lab/MedSAM
- https://github.com/facebookresearch/sam2
- https://github.com/robotics-playground/skills
- https://github.com/garymike/skills

These are starting points, not mandatory dependencies.

### Skill installation rules

- Search for relevant skills before deciding to create a custom workflow.
- Inspect the exact `SKILL.md` and repository contents.
- Verify the repository owner, maintenance status, license, dependencies, and compatibility.
- Review executable scripts and installation behavior before running them.
- Do not blindly execute remote shell scripts.
- Do not install unrelated or redundant skills.
- Prefer project-level skills over global changes when possible.
- Do not modify the user's global agent configuration without explicit necessity.
- Record which skills were actually used and why.

If no suitable skill exists, proceed with documented engineering best practices rather than inventing a dependency.

### Open-source dependency review

For every selected library or pretrained model:

- Verify the official repository.
- Check the license for both code and model weights.
- Check commercial/research usage restrictions.
- Check supported Python, CUDA, PyTorch, Node.js, and operating-system versions.
- Check maintenance status and known incompatibilities.
- Record model checkpoint requirements.
- Avoid downloading unverified weights.
- Avoid introducing unnecessary large dependencies.

Do not select a technology solely because it is popular or has many GitHub stars.

---

## 12. Research and Evaluation

This is an AI research demonstration, so the implementation must be measurable and reproducible.

Create a small evaluation workflow using available project images or legally usable sample data.

Evaluate:

### Segmentation

- Visual mask quality
- Boundary consistency
- Failure cases
- Manual correction workflow

### Reconstruction

- Visual similarity to source photographs
- Texture preservation
- Mesh quality
- Surface continuity
- Viewer performance
- Reconstruction time
- File size

### Longitudinal comparison

- Correct visit association
- Consistent segmentation workflow
- Comparable scale where calibration exists
- Correct handling of missing or invalid measurements
- Clear distinction between visual change and clinically validated improvement

Do not fabricate datasets, metrics, or successful results.

If the repository lacks suitable test images, create synthetic or non-sensitive test fixtures and document the limitation.

---

## 13. Testing and Verification

Do not stop after writing the code.

Run the relevant checks supported by the repository:

- Backend tests
- Frontend tests
- Type checking
- Linting
- Build verification
- API integration tests
- File upload validation tests
- Segmentation pipeline tests
- Reconstruction pipeline tests
- Viewer integration tests
- Database migration checks
- Authorization tests
- Visit comparison tests

Add tests for:

- Invalid image formats
- Excessive file sizes
- Missing images
- Incomplete reconstruction jobs
- Segmentation failure
- Reconstruction failure
- Missing calibration
- Invalid measurement values
- Unauthorized asset access
- Deleted or inaccessible clinical visits

If GPU-dependent tests cannot run in the current environment, clearly identify them and provide a reproducible command for running them on the target server.

Never claim a test passed unless it was actually executed.

---

## 14. Engineering Constraints

- Preserve existing functionality.
- Follow the current codebase conventions.
- Keep AI processing separate from ordinary application business logic.
- Avoid hardcoding model paths, secrets, or environment-specific URLs.
- Use configuration/environment variables where appropriate.
- Keep the pipeline modular and replaceable.
- Avoid unnecessary abstractions.
- Avoid adding dependencies without justification.
- Do not commit model checkpoints or large generated assets unless the repository explicitly requires them.
- Do not use the restricted Sketchfab model or extract its protected assets.
- Do not use fabricated medical measurements.
- Do not represent estimated geometry as a clinically accurate scan.

The feature must be useful as a research prototype while remaining honest about its technical limitations.

---

## 15. Expected Deliverables

Implement the feature in the repository and provide:

1. A concise architecture summary.
2. The selected segmentation and reconstruction methods, with reasons.
3. The implemented frontend workflow.
4. The implemented backend and processing pipeline.
5. Database changes and migrations.
6. The 3D viewer integration.
7. The visit comparison workflow.
8. The measurement/calibration logic.
9. GitHub Skills reviewed or installed, including their repository links and reasons for selection.
10. Dependencies added and their licenses.
11. Tests executed and their actual results.
12. Known limitations and remaining work.
13. A reproducible setup and execution guide.

Create or update the relevant documentation in the project.

Do not merely return a plan or code snippets. Implement the feature end-to-end to the extent supported by the current repository and environment.

If a critical dependency, model checkpoint, GPU capability, or dataset is unavailable, implement the surrounding architecture and a clearly identified fallback, then report exactly what remains blocked.

---

## Final Acceptance Criteria

The feature is considered implemented when:

- A user can upload 1–3 lesion photographs.
- The system produces a segmentation result.
- The user can review and correct the mask.
- The system generates a real textured 3D or explicitly labeled 2.5D reconstruction.
- The model can be rotated and zoomed deeply in the DermaHealth viewer.
- Original photographs and generated assets are persisted securely.
- The viewer state can be restored for a clinical visit.
- A later visit can generate a new reconstruction.
- The application can compare two visits visually.
- Available measurements are based on defensible calibration and clearly labeled.
- The feature is integrated into the existing application rather than implemented as an isolated demo.
- Relevant tests and build checks have been executed.
- The implementation and limitations are documented.

**Work as a senior engineer: inspect first, make evidence-based architectural decisions, implement carefully, test thoroughly, and report honestly.**