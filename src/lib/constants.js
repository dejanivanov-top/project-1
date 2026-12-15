export const AI_TOOLS = ['ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Other']

export const STATUSES = ['Idea', 'Testing', 'In use', 'Rejected']

export const GITHUB_URL = 'https://github.com/dejanivanov-top/project-1'

export const MIN_PASSWORD_LENGTH = 6

// Set by the categorize-use-case Edge Function; mirrors the database check.
export const CATEGORIES = ['Writing', 'Analysis', 'Customer support', 'Coding', 'Research', 'Automation', 'Other']

// Screenshot attachments (private Storage bucket). The bucket enforces the
// same type and size limits on every upload.
export const SCREENSHOT_BUCKET = 'screenshots'
export const SCREENSHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024
