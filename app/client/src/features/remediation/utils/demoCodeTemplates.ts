// JQube — Demo/Mock Codebase & File Synthesizer
// Isolated development-only code synthesizer for simulated IDE experience.

import type { StudioFile, StudioFinding } from '../types/remediation.types';

function generateRealisticFileContent(
  path: string,
  finding: StudioFinding,
  isPatched: boolean
): { original: string; patched: string; diff: string } {
  const lower = path.toLowerCase();

  // 1. package-lock.json / npm lockfile dependency vulnerability
  if (lower.endsWith('package-lock.json') || lower.endsWith('package.json')) {
    const pkgName = lower.includes('ws') || finding.title.toLowerCase().includes('ws') ? 'ws' : 'axios';
    const vulnVer = finding.installedVersion || '8.17.1';
    const fixVer = finding.fixedVersion || '8.20.1';

    const original = `{
  "name": "jqube-workspace-core",
  "version": "1.0.0",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "jqube-workspace-core",
      "version": "1.0.0",
      "dependencies": {
        "${pkgName}": "${vulnVer}",
        "express": "^4.19.2",
        "jsonwebtoken": "^9.0.2"
      }
    },
    "node_modules/${pkgName}": {
      "version": "${vulnVer}",
      "resolved": "https://registry.npmjs.org/${pkgName}/-/${pkgName}-${vulnVer}.tgz",
      "integrity": "sha512-6L7WXYzC3...eR9==","license": "MIT",
      "engines": {
        "node": ">=10.0.0"
      }
    }
  }
}`;

    const patched = `{
  "name": "jqube-workspace-core",
  "version": "1.0.0",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "jqube-workspace-core",
      "version": "1.0.0",
      "dependencies": {
        "${pkgName}": "${fixVer}",
        "express": "^4.19.2",
        "jsonwebtoken": "^9.0.2"
      }
    },
    "node_modules/${pkgName}": {
      "version": "${fixVer}",
      "resolved": "https://registry.npmjs.org/${pkgName}/-/${pkgName}-${fixVer}.tgz",
      "integrity": "sha512-9M2kAQx...vL2==","license": "MIT",
      "engines": {
        "node": ">=10.0.0"
      }
    }
  }
}`;

    const diff = `--- a/${path}
+++ b/${path}
@@ -10,3 +10,3 @@
       "dependencies": {
-        "${pkgName}": "${vulnVer}",
+        "${pkgName}": "${fixVer}",
         "express": "^4.19.2",
@@ -16,3 +16,3 @@
     "node_modules/${pkgName}": {
-      "version": "${vulnVer}",
+      "version": "${fixVer}",
       "resolved": "https://registry.npmjs.org/${pkgName}/-/${pkgName}-${fixVer}.tgz",`;

    return { original, patched, diff };
  }

  // 2. Java Security Configuration / Controller
  if (lower.endsWith('.java')) {
    const original = `package net.jqube.server.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfiguration {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        // [VULNERABILITY] CSRF protection explicitly disabled
        http.csrf().disable();
        
        http.authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/public/**").permitAll()
            .anyRequest().authenticated()
        );
        
        return http.build();
    }
}`;

    const patched = `package net.jqube.server.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfiguration {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        // [REMEDIATED] Enforce standard CSRF protection with secure token repository
        http.csrf(Customizer.withDefaults());
        
        http.authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/public/**").permitAll()
            .anyRequest().authenticated()
        );
        
        return http.build();
    }
}`;

    const diff = `--- a/${path}
+++ b/${path}
@@ -13,3 +13,3 @@
     public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
-        http.csrf().disable();
+        http.csrf(Customizer.withDefaults());
         http.authorizeHttpRequests(auth -> auth`;

    return { original, patched, diff };
  }

  // 3. Dockerfile / Container configuration
  if (lower.includes('docker') || lower.endsWith('.dockerfile')) {
    const original = `FROM openjdk:17-slim
WORKDIR /app
COPY target/*.jar app.jar
# [VULNERABILITY] Root user execution in production container
USER root
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`;

    const patched = `FROM openjdk:17-slim
WORKDIR /app
RUN groupadd -r jqube && useradd -r -g jqube jqube
COPY --chown=jqube:jqube target/*.jar app.jar
# [REMEDIATED] Hardened non-root user execution
USER jqube:jqube
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`;

    const diff = `--- a/${path}
+++ b/${path}
@@ -3,2 +3,3 @@
+RUN groupadd -r jqube && useradd -r -g jqube jqube
-COPY target/*.jar app.jar
-USER root
+COPY --chown=jqube:jqube target/*.jar app.jar
+USER jqube:jqube`;

    return { original, patched, diff };
  }

  // 4. Kubernetes YAML / IaC
  const original = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: jqube-backend
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: app
          image: jqube/backend:latest
          securityContext:
            # [VULNERABILITY] Privileged container execution allowed
            privileged: true
            allowPrivilegeEscalation: true`;

  const patched = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: jqube-backend
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: app
          image: jqube/backend:latest
          securityContext:
            # [REMEDIATED] Dropped root capabilities & enforced least privilege
            privileged: false
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            runAsNonRoot: true`;

  const diff = `--- a/${path}
+++ b/${path}
@@ -11,2 +11,4 @@
-            privileged: true
-            allowPrivilegeEscalation: true
+            privileged: false
+            allowPrivilegeEscalation: false
+            readOnlyRootFilesystem: true
+            runAsNonRoot: true`;

  return { original, patched, diff };
}

// â”€â”€ Base Codebase Template Generator â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function generateBaseCodebase(qube: any): StudioFile[] {
  const qubeName = qube?.qubeName || qube?.name || qube?.repoName || 'ai-based-contactless-ordering';
  const lang = (qube?.language || '').toLowerCase();
  const lowerName = qubeName.toLowerCase();
  const isJava = lang === 'java' || lowerName.includes('spring') || lowerName.includes('jqube-server');

  // 1. Java / Spring Boot Project
  if (isJava) {
    return [
      {
        path: 'pom.xml',
        name: 'pom.xml',
        directory: '.',
        language: 'xml',
        originalCode: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>3.2.0</version>
        <relativePath/>
    </parent>
    <groupId>net.jqube</groupId>
    <artifactId>${qubeName}</artifactId>
    <version>1.0.0-SNAPSHOT</version>
    <name>${qubeName}</name>
    <description>DevSecOps Monitored Enterprise Service</description>

    <properties>
        <java.version>17</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-security</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <scope>runtime</scope>
        </dependency>
    </dependencies>
</project>`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
      {
        path: 'Dockerfile',
        name: 'Dockerfile',
        directory: '.',
        language: 'dockerfile',
        originalCode: `FROM openjdk:17-slim AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
RUN ./mvnw clean package -DskipTests

FROM openjdk:17-slim
WORKDIR /app
RUN groupadd -r jqube && useradd -r -g jqube jqube
COPY --from=build --chown=jqube:jqube /app/target/*.jar app.jar
USER jqube
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
      {
        path: 'README.md',
        name: 'README.md',
        directory: '.',
        language: 'markdown',
        originalCode: `# ${qubeName}

Enterprise Spring Boot backend service protected by JQube DevSecOps Pipeline.

## Continuous Security Engine Checks
- Semgrep SAST: AST Rules & OWASP Top 10 compliance
- Gitleaks: Secrets & Token entropy verification
- Trivy SCA: Dependency manifest auditing`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
      {
        path: 'src/main/resources/application.yml',
        name: 'application.yml',
        directory: 'src/main/resources',
        language: 'yaml',
        originalCode: `server:
  port: 8080
spring:
  application:
    name: ${qubeName}
  datasource:
    url: jdbc:postgresql://localhost:5432/jqube
    username: postgres
    password: \${DB_PASSWORD:secure_password}
  jpa:
    hibernate:
      ddl-auto: update
    show-sql: false`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
      {
        path: 'src/main/java/net/jqube/server/JQubeServer.java',
        name: 'JQubeServer.java',
        directory: 'src/main/java/net/jqube/server',
        language: 'java',
        originalCode: `package net.jqube.server;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class JQubeServer {
    public static void main(String[] args) {
        SpringApplication.run(JQubeServer.class, args);
    }
}`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
      {
        path: 'src/main/java/net/jqube/server/config/SecurityConfiguration.java',
        name: 'SecurityConfiguration.java',
        directory: 'src/main/java/net/jqube/server/config',
        language: 'java',
        originalCode: `package net.jqube.server.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfiguration {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(Customizer.withDefaults());
        http.authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/public/**").permitAll()
            .anyRequest().authenticated()
        );
        return http.build();
    }
}`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
      {
        path: 'src/main/java/net/jqube/server/controllers/ApiController.java',
        name: 'ApiController.java',
        directory: 'src/main/java/net/jqube/server/controllers',
        language: 'java',
        originalCode: `package net.jqube.server.controllers;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class ApiController {

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus() {
        return ResponseEntity.ok(Map.of(
            "status", "HEALTHY",
            "uptime", System.currentTimeMillis()
        ));
    }
}`,
        patchedCode: '',
        findings: [],
        isPatched: false,
      },
    ];
  }

  // 2. Default Full-Stack / Node / React Project (e.g. ai-based-contactless-ordering)
  return [
    {
      path: 'README.md',
      name: 'README.md',
      directory: '.',
      language: 'markdown',
      originalCode: `# ${qubeName}

AI-Powered Restaurant Contactless Ordering System architecture verified by JQube DevSecOps platform.

## Architecture
- **Backend API**: Node.js & Express REST endpoints with JWT authorization
- **Frontend SPA**: React 18 + Vite + TailwindCSS responsive client
- **Container Pipeline**: Hardened multi-stage Dockerfiles and Docker Compose
- **Continuous Remediation**: R-Agent AST patch synthesis & Evidence Gate`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'docker-compose.yml',
      name: 'docker-compose.yml',
      directory: '.',
      language: 'yaml',
      originalCode: `version: '3.8'

services:
  server:
    build:
      context: ./server
      dockerfile: Dockerfile
    ports:
      - "5000:5000"
    environment:
      - PORT=5000
      - MONGO_URI=mongodb://mongo:27017/${qubeName}
      - JWT_SECRET=\${JWT_SECRET:-production_secret_key}
    depends_on:
      - mongo

  client:
    build:
      context: ./client
      dockerfile: Dockerfile
    ports:
      - "3000:80"
    depends_on:
      - server

  mongo:
    image: mongo:6.0
    restart: always
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db

volumes:
  mongo_data:`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: '.gitignore',
      name: '.gitignore',
      directory: '.',
      language: 'text',
      originalCode: `node_modules/
dist/
build/
.env
.env.local
*.log
coverage/
.DS_Store`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    // Server files
    {
      path: 'server/package.json',
      name: 'package.json',
      directory: 'server',
      language: 'json',
      originalCode: `{
  "name": "${qubeName}-server",
  "version": "1.0.0",
  "description": "Backend API service for ${qubeName}",
  "main": "src/server.js",
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js",
    "test": "jest"
  },
  "dependencies": {
    "express": "^4.19.2",
    "cors": "^2.8.5",
    "helmet": "^7.1.0",
    "jsonwebtoken": "^9.0.2",
    "mongoose": "^8.3.1",
    "morgan": "^1.10.0",
    "ws": "^8.20.1"
  },
  "devDependencies": {
    "nodemon": "^3.1.0"
  }
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/Dockerfile',
      name: 'Dockerfile',
      directory: 'server',
      language: 'dockerfile',
      originalCode: `FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .

FROM node:20-alpine
WORKDIR /app
RUN addgroup -S jqube && adduser -S jqube -G jqube
COPY --from=builder --chown=jqube:jqube /app ./
USER jqube
EXPOSE 5000
CMD ["node", "src/server.js"]`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/.env.example',
      name: '.env.example',
      directory: 'server',
      language: 'text',
      originalCode: `PORT=5000
MONGO_URI=mongodb://localhost:27017/${qubeName}
JWT_SECRET=your_super_secret_jwt_key_here
CLIENT_URL=http://localhost:3000`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/server.js',
      name: 'server.js',
      directory: 'server/src',
      language: 'javascript',
      originalCode: `const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { connectDB } = require('./config/database');
const orderRoutes = require('./routes/orderRoutes');
const menuRoutes = require('./routes/menuRoutes');
const authRoutes = require('./routes/authRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000', credentials: true }));
app.use(morgan('dev'));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'HEALTHY', timestamp: new Date().toISOString() });
});

app.use(errorHandler);

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(\`[Server] Running on port \${PORT}\`);
  });
});`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/app.js',
      name: 'app.js',
      directory: 'server/src',
      language: 'javascript',
      originalCode: `const express = require('express');
const app = express();

app.use(express.json());
module.exports = app;`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/config/database.js',
      name: 'database.js',
      directory: 'server/src/config',
      language: 'javascript',
      originalCode: `const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/${qubeName}';
    await mongoose.connect(uri);
    console.log('[Database] MongoDB connection established.');
  } catch (err) {
    console.error('[Database Error]', err.message);
    process.exit(1);
  }
};

module.exports = { connectDB };`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/config/jwt.js',
      name: 'jwt.js',
      directory: 'server/src/config',
      language: 'javascript',
      originalCode: `module.exports = {
  secret: process.env.JWT_SECRET || 'dev_secret_key',
  expiresIn: '24h'
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/controllers/orderController.js',
      name: 'orderController.js',
      directory: 'server/src/controllers',
      language: 'javascript',
      originalCode: `const Order = require('../models/Order');

exports.createOrder = async (req, res, next) => {
  try {
    const { tableNumber, items, totalAmount, specialInstructions } = req.body;
    if (!items || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain items' });
    }
    const order = new Order({
      userId: req.user.id,
      tableNumber,
      items,
      totalAmount,
      specialInstructions,
      status: 'PLACED'
    });
    await order.save();
    return res.status(201).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

exports.getUserOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ userId: req.user.id }).sort({ createdAt: -1 });
    return res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
};

exports.getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    return res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/controllers/menuController.js',
      name: 'menuController.js',
      directory: 'server/src/controllers',
      language: 'javascript',
      originalCode: `const MenuItem = require('../models/MenuItem');

exports.getMenuItems = async (req, res, next) => {
  try {
    const items = await MenuItem.find({ available: true });
    return res.json({ success: true, items });
  } catch (err) {
    next(err);
  }
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/controllers/authController.js',
      name: 'authController.js',
      directory: 'server/src/controllers',
      language: 'javascript',
      originalCode: `const jwt = require('jsonwebtoken');
const { secret, expiresIn } = require('../config/jwt');
const User = require('../models/User');

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || user.password !== password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user._id, role: user.role }, secret, { expiresIn });
    return res.json({ success: true, token, user });
  } catch (err) {
    next(err);
  }
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/controllers/paymentController.js',
      name: 'paymentController.js',
      directory: 'server/src/controllers',
      language: 'javascript',
      originalCode: `exports.processPayment = async (req, res) => {
  const { orderId, amount, method } = req.body;
  return res.json({ success: true, transactionId: 'TX-' + Date.now(), status: 'COMPLETED' });
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/routes/orderRoutes.js',
      name: 'orderRoutes.js',
      directory: 'server/src/routes',
      language: 'javascript',
      originalCode: `const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const { createOrder, getUserOrders, getOrderById } = require('../controllers/orderController');

router.post('/', authenticateToken, createOrder);
router.get('/my-orders', authenticateToken, getUserOrders);
router.get('/:id', authenticateToken, getOrderById);

module.exports = router;`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/routes/menuRoutes.js',
      name: 'menuRoutes.js',
      directory: 'server/src/routes',
      language: 'javascript',
      originalCode: `const express = require('express');
const router = express.Router();
const { getMenuItems } = require('../controllers/menuController');

router.get('/', getMenuItems);

module.exports = router;`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/routes/authRoutes.js',
      name: 'authRoutes.js',
      directory: 'server/src/routes',
      language: 'javascript',
      originalCode: `const express = require('express');
const router = express.Router();
const { login } = require('../controllers/authController');

router.post('/login', login);

module.exports = router;`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/routes/paymentRoutes.js',
      name: 'paymentRoutes.js',
      directory: 'server/src/routes',
      language: 'javascript',
      originalCode: `const express = require('express');
const router = express.Router();
const { processPayment } = require('../controllers/paymentController');

router.post('/process', processPayment);

module.exports = router;`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/models/Order.js',
      name: 'Order.js',
      directory: 'server/src/models',
      language: 'javascript',
      originalCode: `const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  tableNumber: { type: String, required: true },
  items: [{ itemId: String, name: String, quantity: Number, price: Number }],
  totalAmount: { type: Number, required: true },
  status: { type: String, default: 'PLACED' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Order', orderSchema);`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/models/MenuItem.js',
      name: 'MenuItem.js',
      directory: 'server/src/models',
      language: 'javascript',
      originalCode: `const mongoose = require('mongoose');

const menuItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, required: true },
  price: { type: Number, required: true },
  available: { type: Boolean, default: true }
});

module.exports = mongoose.model('MenuItem', menuItemSchema);`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/models/User.js',
      name: 'User.js',
      directory: 'server/src/models',
      language: 'javascript',
      originalCode: `const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, default: 'USER' }
});

module.exports = mongoose.model('User', userSchema);`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/middleware/authMiddleware.js',
      name: 'authMiddleware.js',
      directory: 'server/src/middleware',
      language: 'javascript',
      originalCode: `const jwt = require('jsonwebtoken');
const { secret } = require('../config/jwt');

exports.authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, secret, (err, user) => {
    if (err) return res.status(403).json({ error: 'Token expired or invalid' });
    req.user = user;
    next();
  });
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'server/src/middleware/errorHandler.js',
      name: 'errorHandler.js',
      directory: 'server/src/middleware',
      language: 'javascript',
      originalCode: `exports.errorHandler = (err, req, res, next) => {
  console.error('[Error Stack]', err.stack);
  res.status(err.status || 500).json({
    error: {
      message: err.message || 'Internal Server Error'
    }
  });
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    // Client files
    {
      path: 'client/package.json',
      name: 'package.json',
      directory: 'client',
      language: 'json',
      originalCode: `{
  "name": "${qubeName}-client",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "lucide-react": "^0.344.0",
    "axios": "^1.12.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.2.1",
    "vite": "^5.1.4",
    "tailwindcss": "^3.4.1"
  }
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/vite.config.js',
      name: 'vite.config.js',
      directory: 'client',
      language: 'javascript',
      originalCode: `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:5000'
    }
  }
});`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/index.html',
      name: 'index.html',
      directory: 'client',
      language: 'html',
      originalCode: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${qubeName}</title>
  </head>
  <body class="bg-zinc-950 text-white">
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/Dockerfile',
      name: 'Dockerfile',
      directory: 'client',
      language: 'dockerfile',
      originalCode: `FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/tailwind.config.js',
      name: 'tailwind.config.js',
      directory: 'client',
      language: 'javascript',
      originalCode: `/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/main.jsx',
      name: 'main.jsx',
      directory: 'client/src',
      language: 'javascript',
      originalCode: `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/App.jsx',
      name: 'App.jsx',
      directory: 'client/src',
      language: 'javascript',
      originalCode: `import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Menu from './components/Menu';
import Cart from './components/Cart';
import OrderTracking from './components/OrderTracking';
import QRScanner from './components/QRScanner';
import { CartProvider } from './context/CartContext';

export default function App() {
  const [activeTab, setActiveTab] = useState('menu');
  const [tableNumber, setTableNumber] = useState('Table 4');

  return (
    <CartProvider>
      <div className="min-h-screen bg-zinc-950 text-white font-sans">
        <Navbar tableNumber={tableNumber} activeTab={activeTab} onSelectTab={setActiveTab} />
        <main className="max-w-6xl mx-auto px-4 py-6">
          {activeTab === 'menu' && <Menu tableNumber={tableNumber} />}
          {activeTab === 'cart' && <Cart onProceedToPayment={() => setActiveTab('tracking')} />}
          {activeTab === 'tracking' && <OrderTracking />}
          {activeTab === 'scanner' && <QRScanner onScanSuccess={(tbl) => { setTableNumber(tbl); setActiveTab('menu'); }} />}
        </main>
      </div>
    </CartProvider>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/index.css',
      name: 'index.css',
      directory: 'client/src',
      language: 'css',
      originalCode: `@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/components/Navbar.jsx',
      name: 'Navbar.jsx',
      directory: 'client/src/components',
      language: 'javascript',
      originalCode: `import React from 'react';
import { ShoppingBag, Utensils } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function Navbar({ tableNumber, activeTab, onSelectTab }) {
  const { totalItems } = useCart();
  return (
    <header className="h-16 border-b border-zinc-800 bg-zinc-900/80 px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Utensils className="w-5 h-5 text-orange-400" />
        <span className="text-sm font-bold">${qubeName}</span>
        <span className="text-xs text-zinc-500 font-mono">({tableNumber})</span>
      </div>
      <nav className="flex items-center gap-2">
        <button onClick={() => onSelectTab('menu')} className="px-3 py-1.5 rounded-lg text-xs font-semibold">Menu</button>
        <button onClick={() => onSelectTab('cart')} className="px-3 py-1.5 rounded-lg text-xs font-semibold">Cart ({totalItems})</button>
      </nav>
    </header>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/components/Menu.jsx',
      name: 'Menu.jsx',
      directory: 'client/src/components',
      language: 'javascript',
      originalCode: `import React from 'react';

export default function Menu({ tableNumber }) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Menu for {tableNumber}</h2>
      <p className="text-sm text-zinc-400">Select culinary selections to order instantly.</p>
    </div>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/components/Cart.jsx',
      name: 'Cart.jsx',
      directory: 'client/src/components',
      language: 'javascript',
      originalCode: `import React from 'react';
import { useCart } from '../context/CartContext';

export default function Cart({ onProceedToPayment }) {
  const { cartItems, totalPrice } = useCart();
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Your Table Order</h2>
      <button onClick={onProceedToPayment} className="px-4 py-2 bg-orange-500 text-white rounded-lg">Proceed to Payment (\${totalPrice})</button>
    </div>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/components/OrderTracking.jsx',
      name: 'OrderTracking.jsx',
      directory: 'client/src/components',
      language: 'javascript',
      originalCode: `import React from 'react';

export default function OrderTracking() {
  return (
    <div className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl space-y-3">
      <h3 className="text-sm font-bold">Kitchen Status: Preparing Order</h3>
      <p className="text-xs text-zinc-400">Estimated delivery to table: 8 mins</p>
    </div>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/components/QRScanner.jsx',
      name: 'QRScanner.jsx',
      directory: 'client/src/components',
      language: 'javascript',
      originalCode: `import React from 'react';

export default function QRScanner({ onScanSuccess }) {
  return (
    <div className="text-center py-12">
      <button onClick={() => onScanSuccess('Table 7')} className="px-4 py-2 bg-zinc-800 rounded-lg text-xs">Simulate QR Scan (Table 7)</button>
    </div>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/components/PaymentModal.jsx',
      name: 'PaymentModal.jsx',
      directory: 'client/src/components',
      language: 'javascript',
      originalCode: `import React from 'react';

export default function PaymentModal({ amount, onClose, onPaySuccess }) {
  return (
    <div className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl space-y-4">
      <h3 className="text-sm font-bold">Contactless Payment â€” \${amount}</h3>
      <button onClick={onPaySuccess} className="px-4 py-2 bg-emerald-600 rounded-lg text-xs text-white">Confirm Payment</button>
    </div>
  );
}`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/context/CartContext.jsx',
      name: 'CartContext.jsx',
      directory: 'client/src/context',
      language: 'javascript',
      originalCode: `import React, { createContext, useContext, useState } from 'react';

const CartContext = createContext();

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([]);
  const totalItems = cartItems.reduce((acc, i) => acc + (i.quantity || 1), 0);
  const totalPrice = cartItems.reduce((acc, i) => acc + (i.price * (i.quantity || 1)), 0);

  return (
    <CartContext.Provider value={{ cartItems, totalItems, totalPrice }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/context/AuthContext.jsx',
      name: 'AuthContext.jsx',
      directory: 'client/src/context',
      language: 'javascript',
      originalCode: `import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState({ name: 'Guest Table' });
  return <AuthContext.Provider value={{ user, setUser }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
    {
      path: 'client/src/services/api.js',
      name: 'api.js',
      directory: 'client/src/services',
      language: 'javascript',
      originalCode: `import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = \`Bearer \${token}\`;
  return config;
});

export default api;`,
      patchedCode: '',
      findings: [],
      isPatched: false,
    },
  ];
}


export { generateRealisticFileContent, generateBaseCodebase };
