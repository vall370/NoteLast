#!/bin/bash

# EvernoteClone Backend Startup Script
set -e

echo "🚀 Starting EvernoteClone Backend..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Docker is installed and running
check_docker() {
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed. Please install Docker first."
        exit 1
    fi

    if ! docker info &> /dev/null; then
        print_error "Docker is not running. Please start Docker first."
        exit 1
    fi

    print_success "Docker is available and running"
}

# Check if docker-compose is available
check_docker_compose() {
    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        print_error "Docker Compose is not available. Please install Docker Compose."
        exit 1
    fi

    print_success "Docker Compose is available"
}

# Create necessary directories
create_directories() {
    print_status "Creating necessary directories..."
    
    cd backend-design
    
    mkdir -p uploads
    mkdir -p logs
    mkdir -p database/init
    mkdir -p redis
    
    print_success "Directories created"
}

# Create Redis configuration
create_redis_config() {
    print_status "Creating Redis configuration..."
    
    cat > redis/redis.conf << 'EOF'
# Redis Configuration for EvernoteClone

# Basic configuration
bind 0.0.0.0
port 6379
protected-mode no

# Memory management
maxmemory 256mb
maxmemory-policy allkeys-lru

# Persistence
save 900 1
save 300 10
save 60 10000

# Append only file
appendonly yes
appendfsync everysec

# Security
requirepass evernote_redis_password

# Logging
loglevel notice
EOF

    print_success "Redis configuration created"
}

# Initialize database
init_database() {
    print_status "Creating database initialization script..."
    
    cat > database/init/01-init.sql << 'EOF'
-- Initialize EvernoteClone Database

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create database user (if not exists)
DO
$do$
BEGIN
   IF NOT EXISTS (
      SELECT FROM pg_catalog.pg_roles
      WHERE  rolname = 'evernote_user') THEN

      CREATE ROLE evernote_user LOGIN PASSWORD 'evernote_password';
   END IF;
END
$do$;

-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE evernote_clone TO evernote_user;
GRANT ALL ON SCHEMA public TO evernote_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO evernote_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO evernote_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO evernote_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO evernote_user;
EOF

    print_success "Database initialization script created"
}

# Check environment file
check_env_file() {
    print_status "Checking environment configuration..."
    
    if [ ! -f .env ]; then
        print_warning ".env file not found, copying from .env.example"
        cp .env.example .env
        print_warning "Please review and update .env file with your configuration"
    else
        print_success "Environment file found"
    fi
}

# Build and start services
start_services() {
    print_status "Starting backend services..."
    
    # Start infrastructure services first
    print_status "Starting database and Redis..."
    docker-compose up -d postgres redis
    
    # Wait for database to be ready
    print_status "Waiting for database to be ready..."
    sleep 10
    
    # Check if database is ready
    until docker-compose exec postgres pg_isready -U evernote_user -d evernote_clone; do
        print_status "Waiting for database..."
        sleep 2
    done
    
    print_success "Database is ready"
    
    # Install dependencies and run migrations
    print_status "Installing dependencies..."
    npm install
    
    print_status "Generating Prisma client..."
    npm run db:generate
    
    print_status "Running database migrations..."
    npm run db:migrate
    
    print_success "Database setup complete"
    
    # Start the API server
    print_status "Starting API server..."
    docker-compose up -d api
    
    # Wait for API to be ready
    print_status "Waiting for API server to start..."
    until curl -f http://localhost:3000/health &> /dev/null; do
        print_status "Waiting for API server..."
        sleep 2
    done
    
    print_success "API server is running"
}

# Show status and helpful information
show_status() {
    print_success "🎉 EvernoteClone Backend is now running!"
    echo ""
    echo "📋 Service Status:"
    echo "  • PostgreSQL: http://localhost:5432"
    echo "  • Redis: http://localhost:6379"
    echo "  • API Server: http://localhost:3000"
    echo "  • Health Check: http://localhost:3000/health"
    echo ""
    echo "📚 Useful Commands:"
    echo "  • View logs: docker-compose logs -f api"
    echo "  • Stop services: docker-compose down"
    echo "  • Restart services: docker-compose restart"
    echo "  • Database console: docker-compose exec postgres psql -U evernote_user -d evernote_clone"
    echo "  • Redis console: docker-compose exec redis redis-cli -a evernote_redis_password"
    echo ""
    echo "🔧 Development:"
    echo "  • API Documentation: http://localhost:3000/api-docs (when available)"
    echo "  • Database Admin: Start with 'docker-compose --profile tools up -d pgadmin'"
    echo "  • Redis Admin: Start with 'docker-compose --profile tools up -d redis-commander'"
    echo ""
}

# Main execution
main() {
    echo "🔍 Checking prerequisites..."
    check_docker
    check_docker_compose
    
    print_status "Setting up backend environment..."
    create_directories
    create_redis_config
    init_database
    check_env_file
    
    print_status "Starting services..."
    start_services
    
    show_status
    
    print_success "Backend startup complete! 🚀"
}

# Handle script arguments
case "${1:-}" in
    "status")
        echo "📊 Service Status:"
        docker-compose ps
        echo ""
        echo "🔗 Health Checks:"
        echo -n "API Server: "
        if curl -f http://localhost:3000/health &> /dev/null; then
            echo "✅ Healthy"
        else
            echo "❌ Unhealthy"
        fi
        ;;
    "logs")
        docker-compose logs -f ${2:-api}
        ;;
    "stop")
        print_status "Stopping services..."
        docker-compose down
        print_success "Services stopped"
        ;;
    "restart")
        print_status "Restarting services..."
        docker-compose restart
        print_success "Services restarted"
        ;;
    "clean")
        print_warning "This will remove all containers and volumes. Data will be lost!"
        read -p "Are you sure? (y/N): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            docker-compose down -v --remove-orphans
            docker system prune -f
            print_success "Cleanup complete"
        else
            print_status "Cleanup cancelled"
        fi
        ;;
    "help"|"-h"|"--help")
        echo "EvernoteClone Backend Management Script"
        echo ""
        echo "Usage: $0 [command]"
        echo ""
        echo "Commands:"
        echo "  (no args)  Start the backend services"
        echo "  status     Show service status and health"
        echo "  logs       Show service logs (optionally specify service)"
        echo "  stop       Stop all services"
        echo "  restart    Restart all services"
        echo "  clean      Remove all containers and volumes (destructive)"
        echo "  help       Show this help message"
        echo ""
        echo "Examples:"
        echo "  $0                 # Start backend"
        echo "  $0 status          # Check status"
        echo "  $0 logs api        # Show API logs"
        echo "  $0 logs postgres   # Show database logs"
        echo ""
        ;;
    *)
        main
        ;;
esac