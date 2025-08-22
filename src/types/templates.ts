export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  content: string;
  tags: string[];
  icon: string;
  category: 'general' | 'meeting' | 'project' | 'personal';
}

export const defaultTemplates: NoteTemplate[] = [
  {
    id: 'meeting_notes',
    name: 'Meeting Notes',
    description: 'Template for meeting notes with agenda and action items',
    content: `# Meeting Notes

**Date:** ${new Date().toLocaleDateString()}
**Attendees:** 
**Duration:** 

## Agenda
- [ ] 
- [ ] 
- [ ] 

## Notes


## Action Items
- [ ] 
- [ ] 
- [ ] 

## Next Meeting
**Date:** 
**Topics:** 
`,
    tags: ['meeting', 'work'],
    icon: 'people',
    category: 'meeting',
  },
  {
    id: 'daily_journal',
    name: 'Daily Journal',
    description: 'Daily reflection and planning template',
    content: `# ${new Date().toLocaleDateString()} - Daily Journal

## Today I'm grateful for:
- 
- 
- 

## Today's priorities:
- [ ] 
- [ ] 
- [ ] 

## Thoughts and reflections:


## Tomorrow I will focus on:
- 
- 
- 
`,
    tags: ['journal', 'personal', 'daily'],
    icon: 'book',
    category: 'personal',
  },
  {
    id: 'project_outline',
    name: 'Project Outline',
    description: 'Template for planning and tracking projects',
    content: `# Project: [Project Name]

## Overview
**Start Date:** ${new Date().toLocaleDateString()}
**Expected Completion:** 
**Status:** Planning

## Objectives
- 
- 
- 

## Key Stakeholders
- 
- 
- 

## Timeline
### Phase 1: Planning
- [ ] 
- [ ] 

### Phase 2: Execution
- [ ] 
- [ ] 

### Phase 3: Review
- [ ] 
- [ ] 

## Resources Needed
- 
- 
- 

## Risks and Mitigation
| Risk | Probability | Impact | Mitigation |
|------|-------------|---------|------------|
|      |             |         |            |

## Notes

`,
    tags: ['project', 'planning', 'work'],
    icon: 'briefcase',
    category: 'project',
  },
  {
    id: 'shopping_list',
    name: 'Shopping List',
    description: 'Simple shopping list template',
    content: `# Shopping List - ${new Date().toLocaleDateString()}

## Groceries
- [ ] 
- [ ] 
- [ ] 

## Household Items
- [ ] 
- [ ] 
- [ ] 

## Personal Care
- [ ] 
- [ ] 
- [ ] 

## Other
- [ ] 
- [ ] 
- [ ] 

**Total Budget:** $
**Estimated Total:** $
`,
    tags: ['shopping', 'personal', 'list'],
    icon: 'basket',
    category: 'personal',
  },
  {
    id: 'book_notes',
    name: 'Book Notes',
    description: 'Template for taking notes while reading',
    content: `# Book Notes: [Book Title]

**Author:** 
**Start Date:** ${new Date().toLocaleDateString()}
**Finish Date:** 
**Rating:** ★★★★★

## Summary


## Key Takeaways
- 
- 
- 

## Favorite Quotes
> ""

> ""

> ""

## Personal Reflections


## Action Items
- [ ] 
- [ ] 
- [ ] 

## Related Books/Resources
- 
- 
- 
`,
    tags: ['book', 'notes', 'learning'],
    icon: 'library',
    category: 'personal',
  },
  {
    id: 'travel_plan',
    name: 'Travel Planning',
    description: 'Template for planning trips and vacations',
    content: `# Travel Plan: [Destination]

**Travel Dates:** ${new Date().toLocaleDateString()} - 
**Travelers:** 
**Budget:** $

## Flight Information
**Departure:** 
- Date/Time: 
- Flight: 
- Confirmation: 

**Return:** 
- Date/Time: 
- Flight: 
- Confirmation: 

## Accommodation
**Hotel/Airbnb:** 
**Address:** 
**Check-in:** 
**Check-out:** 
**Confirmation:** 

## Itinerary
### Day 1
- [ ] 
- [ ] 

### Day 2
- [ ] 
- [ ] 

## Packing List
### Clothes
- [ ] 
- [ ] 

### Electronics
- [ ] Chargers
- [ ] Camera
- [ ] Adapter

### Documents
- [ ] Passport/ID
- [ ] Tickets
- [ ] Insurance

## Emergency Contacts
- Embassy: 
- Local Emergency: 
- Insurance: 

## Notes

`,
    tags: ['travel', 'planning', 'personal'],
    icon: 'airplane',
    category: 'personal',
  },
];

export const getTemplatesByCategory = (category?: string) => {
  if (!category) return defaultTemplates;
  return defaultTemplates.filter(template => template.category === category);
};

export const searchTemplates = (query: string) => {
  const lowercaseQuery = query.toLowerCase();
  return defaultTemplates.filter(template =>
    template.name.toLowerCase().includes(lowercaseQuery) ||
    template.description.toLowerCase().includes(lowercaseQuery) ||
    template.tags.some(tag => tag.toLowerCase().includes(lowercaseQuery))
  );
};