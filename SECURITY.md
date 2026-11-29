# Security Features & Guards

## Implemented Security Controls

### 1. Input Validation

#### UUID Validation
- **Pipe**: `UuidValidationPipe`
- **Purpose**: Validates all ID parameters are properly formatted UUIDs
- **Applied to**: All endpoints accepting resource IDs (rentals, powerbanks, etc.)
- **Protection**: Prevents injection attacks and malformed requests

#### Schema Validation
- **Library**: Zod
- **Coverage**: All request DTOs
- **Features**:
  - Type safety
  - String length limits (max 500 chars for reason fields)
  - Email format validation
  - UUID format validation
  - Required/optional field enforcement

### 2. Rate Limiting

#### Authentication Endpoints
- **Guard**: `AuthRateLimitGuard` (existing)
- **Endpoints**: login, register, password reset, email verification
- **Limits**: Configured per endpoint

#### Critical Operations
- **Guard**: `OperationRateLimitGuard` (new)
- **Endpoints**:
  - `POST /rentals/checkout`: 5 requests/minute, 5-minute block on exceed
  - `POST /rentals/:id/checkin`: 10 requests/minute
- **Purpose**: Prevent abuse of rental system

### 3. Authorization & Access Control

#### Shop Access Control
- **Guard**: `ShopAccessGuard`
- **Purpose**: Ensures staff can only access powerbanks in their assigned shops
- **Bypass**: Admin role has access to all shops
- **Applied to**:
  - All powerbank status update endpoints
  - Shop-specific operations

#### Resource Ownership
- **Guard**: `ResourceOwnershipGuard`
- **Purpose**: Users can only access their own rentals
- **Features**:
  - Checks rental ownership before allowing access
  - Admins and staff can bypass for support purposes
  - Returns 403 Forbidden for unauthorized access

### 4. Data Integrity

#### Atomic Operations
- **Implementation**: Database transactions with pessimistic locking
- **Applied to**: Checkout process
- **Protection**: Prevents race conditions and double-checkout

#### State Validation
- **Implementation**: Service-level checks
- **Applied to**: Rental status transitions, powerbank status changes
- **Protection**: Ensures valid state machine transitions

### 5. Sanitization (Planned)

#### Text Input Sanitization
- **Decorators**: `@Sanitize()`, `@StripHtml()`
- **Features**:
  - Trim whitespace
  - Remove null bytes
  - Strip HTML tags
  - Limit string length
- **Status**: Implementation ready, pending application to DTOs

### 6. Logging & Audit

#### Sensitive Data Protection
- **Principle**: Never log passwords, tokens, or full PII
- **Implementation**: Audit service with structured logging
- **Coverage**: All state changes tracked with actor ID

## Security Checklist for Field Testing

### Pre-Deployment
- [x] UUID validation on all ID parameters
- [x] Rate limiting on checkout/checkin
- [x] Shop scoping for staff operations
- [x] String length limits on text inputs
- [x] Pessimistic locking on checkout
- [x] Role-based access control
- [ ] Environment variables validated
- [ ] HTTPS enforced in production
- [ ] CORS configured properly

### Monitoring
- [ ] Set up alerts for rate limit violations
- [ ] Monitor failed authorization attempts
- [ ] Track checkout failures and patterns
- [ ] Log unusual access patterns

### Incident Response
- [ ] Document security contact info
- [ ] Define escalation procedures
- [ ] Prepare rollback procedures
- [ ] Test backup restoration

## Known Limitations

1. **Public Endpoints**: Available powerbanks list is public (by design for QR scanning)
2. **Email Verification**: Required before checkout but not enforced at registration
3. **Phone Verification**: Photo verification required but could be bypassed with fake images
4. **Rate Limiting**: Requires Redis; falls back to no rate limiting if Redis unavailable

## Security Best Practices for Operators

1. **User Management**:
   - Review shop staff assignments regularly
   - Revoke access immediately when staff leave
   - Use strong password requirements

2. **Powerbank Management**:
   - Mark lost/stolen powerbanks immediately
   - Regular audits of powerbank status
   - Review unreturned rental patterns

3. **Financial Controls**:
   - Monitor wallet balances
   - Review outstanding balances
   - Audit rental charges

4. **Data Protection**:
   - Regular database backups
   - Encrypt sensitive data at rest
   - Use secure API keys

## Reporting Security Issues

**DO NOT** create public GitHub issues for security vulnerabilities.

Contact: [security contact email]

Include:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)
