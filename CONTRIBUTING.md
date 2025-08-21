# 🤝 Contributing to EvernoteClone

We love contributions! This document provides guidelines for contributing to the EvernoteClone project.

## 📋 Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Process](#development-process)
- [Pull Request Process](#pull-request-process)
- [Coding Standards](#coding-standards)
- [Testing Guidelines](#testing-guidelines)
- [Documentation](#documentation)

## 📜 Code of Conduct

This project adheres to a code of conduct. By participating, you are expected to uphold this code. Please report unacceptable behavior to the maintainers.

### Our Standards

- **Be respectful** and inclusive
- **Be constructive** in discussions and feedback
- **Focus on the code** and technical aspects
- **Help others learn** and grow
- **Celebrate diversity** of thought and background

## 🚀 Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Git
- Expo CLI
- A code editor (VS Code recommended)

### Development Setup

1. **Fork the repository**
   ```bash
   # Click the "Fork" button on GitHub, then:
   git clone https://github.com/YOUR_USERNAME/EvernoteClone.git
   cd EvernoteClone
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Create a branch**
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/issue-description
   ```

4. **Start development**
   ```bash
   npm start
   ```

## 🔄 Development Process

### Branch Naming Conventions

- `feature/feature-name` - New features
- `fix/bug-description` - Bug fixes
- `docs/update-description` - Documentation updates
- `refactor/component-name` - Code refactoring
- `test/test-description` - Adding or updating tests
- `chore/task-description` - Maintenance tasks

### Commit Message Format

We use [Conventional Commits](https://www.conventionalcommits.org/) format:

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

**Types:**
- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation changes
- `style:` Code style changes (formatting, etc.)
- `refactor:` Code refactoring
- `test:` Adding or updating tests
- `chore:` Maintenance tasks

**Examples:**
```bash
feat(tasks): add priority levels to task creation
fix(navigation): resolve sidebar navigation on mobile
docs: update README with installation instructions
refactor(components): simplify file upload component
```

## 🔍 Pull Request Process

### Before Submitting

- [ ] Code follows the project's coding standards
- [ ] All tests pass (when available)
- [ ] Documentation is updated if needed
- [ ] Self-review of the code changes
- [ ] No console.log statements or debugging code
- [ ] Branch is up to date with main branch

### PR Title and Description

**Title Format:**
```
<type>: Brief description of changes
```

**Description Template:**
```markdown
## 📝 Description
Brief description of the changes and why they were needed.

## 🔄 Type of Change
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that causes existing functionality to change)
- [ ] Documentation update

## 🧪 Testing
- [ ] Tested on iOS
- [ ] Tested on Android  
- [ ] Tested on Web
- [ ] Edge cases considered and tested

## 📱 Screenshots (if applicable)
Include screenshots or GIFs showing the changes in action.

## ✅ Checklist
- [ ] My code follows the project's style guidelines
- [ ] I have performed a self-review of my code
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests that prove my fix is effective or that my feature works
```

### Review Process

1. **Automated Checks**: PRs will be automatically checked for basic requirements
2. **Code Review**: Maintainers will review your code for quality and standards
3. **Testing**: Changes will be tested across different platforms
4. **Feedback**: Address any requested changes promptly
5. **Merge**: Once approved, your PR will be merged

## 💻 Coding Standards

### TypeScript Guidelines

- **Use TypeScript** for all new code
- **Define proper interfaces** for data structures
- **Avoid `any` type** - use proper typing
- **Use meaningful variable names**
- **Add JSDoc comments** for complex functions

```typescript
// ✅ Good
interface TaskPriority {
  level: 'low' | 'medium' | 'high';
  color: string;
  order: number;
}

const createTask = (title: string, priority: TaskPriority): Task => {
  // Implementation
};

// ❌ Bad
const createTask = (title: any, priority: any): any => {
  // Implementation
};
```

### React Native Best Practices

- **Use functional components** with hooks
- **Follow React hooks rules**
- **Use proper prop types** with TypeScript
- **Implement proper error boundaries**
- **Use meaningful component names**

```typescript
// ✅ Good
interface TaskItemProps {
  task: Task;
  onToggle: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}

const TaskItem: React.FC<TaskItemProps> = ({ task, onToggle, onDelete }) => {
  // Component implementation
};

// ❌ Bad
const TaskItem = ({ task, onToggle, onDelete }: any) => {
  // Component implementation
};
```

### Styling Guidelines

- **Use StyleSheet.create()** for component styles
- **Follow consistent naming** for style objects
- **Use theme colors** from the theme system
- **Implement responsive design** considerations

```typescript
// ✅ Good
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  taskItem: {
    padding: 16,
    backgroundColor: 'white',
    borderRadius: 8,
    marginBottom: 8,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
});
```

### File Organization

```
src/
├── components/          # Reusable components
│   ├── common/         # Common UI components
│   └── specific/       # Feature-specific components
├── screens/            # Screen components
├── navigation/         # Navigation configuration
├── store/             # Redux store and slices
├── services/          # API and data services
├── types/             # TypeScript type definitions
├── utils/             # Utility functions
├── hooks/             # Custom React hooks
└── styles/            # Shared styles and themes
```

## 🧪 Testing Guidelines

### Unit Tests
- Test individual functions and components
- Mock external dependencies
- Cover edge cases and error scenarios
- Aim for high test coverage

### Integration Tests
- Test component interactions
- Test navigation flows
- Test data flow between components

### Platform Testing
- **iOS**: Test on physical device and simulator
- **Android**: Test on physical device and emulator
- **Web**: Test on different browsers and screen sizes

## 📚 Documentation

### Code Documentation
- **Add JSDoc comments** for complex functions
- **Document component props** with TypeScript interfaces
- **Include usage examples** for complex components
- **Explain business logic** in comments

### README Updates
- Update installation instructions if dependencies change
- Add new features to the features list
- Update screenshots if UI changes significantly
- Keep the roadmap section current

## 🐛 Reporting Issues

### Bug Reports
Include:
- **Clear description** of the issue
- **Steps to reproduce** the problem
- **Expected vs actual behavior**
- **Platform information** (iOS/Android/Web)
- **Device information** if relevant
- **Screenshots or videos** if helpful

### Feature Requests
Include:
- **Clear description** of the requested feature
- **Use case** explaining why it's needed
- **Proposed implementation** if you have ideas
- **Mockups or wireframes** if applicable

## 🎯 Development Focus Areas

We're particularly interested in contributions for:

### High Priority
- **Performance optimizations**
- **Accessibility improvements**
- **Cross-platform consistency**
- **Error handling and edge cases**

### Medium Priority
- **UI/UX enhancements**
- **Additional file format support**
- **Advanced search features**
- **Keyboard shortcuts**

### Future Features
- **Cloud synchronization**
- **Collaborative editing**
- **Plugin system**
- **Advanced export options**

## ❓ Getting Help

If you need help with contributing:

- 📧 **Email**: dev@evernoteclone.com
- 💬 **Discord**: [Join our developer community](https://discord.gg/evernoteclone-dev)
- 📚 **Documentation**: [Full development docs](https://docs.evernoteclone.com/development)
- 🐛 **Issues**: [GitHub Issues](https://github.com/yourusername/EvernoteClone/issues)

## 🙏 Recognition

Contributors will be recognized in:
- **README.md** contributors section
- **Release notes** for significant contributions
- **Hall of fame** on the project website
- **Special thanks** in the app's about section

---

Thank you for contributing to EvernoteClone! Your efforts help make this project better for everyone. 🚀