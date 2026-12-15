# Spec for screenshot-attachment

branch: claude/feature/screenshot-attachment

## Summary
Stretch goal 2. An employee can attach one image (for example a screenshot of the AI tool in action) to each of their use cases. The image is stored in a private Supabase Storage bucket, never publicly reachable. Storage policies, enforced in the database like every other rule in this app, allow only the use case's author and managers to view the image, and only the author to add, replace or remove it. The app shows the image on the use case's edit page and lets managers open it from the review page.

## Functional Requirements
- A new private Storage bucket holds the screenshots. It has no public URL; images are shown only through short-lived signed links created for a logged-in user who is allowed to see them.
- Each use case has at most one image. The use case records which image belongs to it, so the app knows whether one exists.
- Images are stored under a path that identifies the author and the use case, so the Storage policies can check who owns each file.
- Storage policies:
  - The author can upload, replace and delete the image of their own use case.
  - The author can view the image of their own use case.
  - Managers can view every image, but cannot upload, replace or delete one.
  - Other employees and logged-out visitors cannot view, list, upload or delete anything.
- Only image files are accepted (PNG, JPEG, WebP, GIF), up to a size limit (5 MB). The bucket itself enforces the type and size, not only the form.
- Create and edit form:
  - An optional "Screenshot" field to pick one image, with a preview before saving.
  - On edit, the current image is shown, with options to replace it or remove it.
  - The use case saves first; then the image uploads. If the upload fails, the use case is still saved and the user sees a plain-word message saying the image was not attached.
- My use cases: a small marker or thumbnail shows which use cases have an image.
- Manager review: a use case with an image shows a "View screenshot" control that opens the image.
- Deleting a use case also deletes its image, so no orphan files remain.
- Employees still cannot change `status`, `manager_comment` or `category`; attaching an image does not weaken the existing rules. Managers still can change only `status` and `manager_comment` on other people's use cases.

## Possible Edge Cases 
- A file that is not an image, or is larger than the limit: refused with a clear message, before and at upload.
- Replacing an image: the old file must not be left behind.
- Removing the image without uploading a new one.
- The upload succeeds but recording it on the use case fails (or the other way round): the app must not show a broken image; it should recover or clean up.
- A signed link expires while the page is open: reopening the image creates a fresh link.
- An employee guesses another user's file path: viewing, listing, overwriting and deleting are all refused.
- A manager tries to upload or delete an image on someone else's use case: refused.
- A logged-out visitor uses a direct Storage URL: refused.
- Deleting a use case whose image is already missing: the delete still succeeds.
- Very large or unusually shaped images: shown scaled down without breaking the layout.

## Acceptance Criteria 
- An employee can attach an image when creating or editing a use case, and see it again on the edit page.
- The image can be replaced and removed.
- The bucket is private: no public URL opens any image.
- Another employee cannot view, list, upload over or delete an image that isn't theirs, even with the exact path.
- A manager can view any use case's image from the review page, and cannot upload or delete one.
- Logged-out visitors can't reach any image.
- Non-image files and files over the size limit are refused by the bucket.
- Deleting a use case removes its image.
- Every item on the acceptance checklist still passes.

## Open Questions 
- Should managers also be able to remove an inappropriate image? (Default: no, only the author.)
- Is 5 MB a good size limit? (Default: yes.)
- Should the image show as a thumbnail in the lists, or only behind a "View screenshot" control? (Default: a small marker in My use cases, a "View screenshot" control on the review page, the full image on the edit page.)
- Should the sample data include an image? (Default: no.)

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- Frontend validation refuses non-image files and files over the size limit.
- Creating a use case with an image uploads it after the use case is saved, under the author and use case path; a failed upload still saves the use case and shows a message.
- Replacing and removing an image call the right Storage actions.
- The review page shows "View screenshot" only for use cases that have an image.
- Database and Storage security checks, added to the SQL security test: the author can upload and view their own image; another employee cannot view, list, upload or delete it; a manager can view but not upload or delete; logged-out visitors get nothing; the bucket refuses non-image files and oversized files.
