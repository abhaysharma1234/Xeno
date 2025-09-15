import nodemailer from 'nodemailer';
import { createTransport, Transporter } from 'nodemailer';
import { logger } from './logger';
import config from '../config';

// Email template interface
export interface EmailTemplate {
  subject: string;
  text: string;
  html: string;
}

// Email options interface
export interface EmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  template?: string;
  context?: Record<string, any>;
  attachments?: Array<{
    filename: string;
    content?: string | Buffer;
    path?: string;
    contentType?: string;
  }>;
}

class EmailService {
  private transporter: Transporter;
  private from: string;

  constructor() {
    // Initialize nodemailer transporter
    this.transporter = createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.secure, // true for 465, false for other ports
      auth: {
        user: config.email.user,
        pass: config.email.password,
      },
      tls: {
        rejectUnauthorized: false, // For self-signed certificates
      },
    });

    // Set default from address
    this.from = `"${config.email.fromName}" <${config.email.fromEmail}>`;

    // Verify connection configuration
    this.verifyConnection();
  }

  // Verify SMTP connection
  private async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      logger.info('SMTP server connection verified');
      return true;
    } catch (error) {
      logger.error('Error verifying SMTP connection:', error);
      return false;
    }
  }

  // Send email
  public async sendEmail(options: EmailOptions): Promise<boolean> {
    try {
      const { to, subject, text, html, attachments, template, context } = options;

      // Prepare email options
      const mailOptions = {
        from: this.from,
        to: Array.isArray(to) ? to.join(', ') : to,
        subject,
        text,
        html,
        attachments,
      };

      // If a template is provided, render it
      if (template) {
        const templateContent = await this.renderTemplate(template, context || {});
        if (templateContent) {
          mailOptions.subject = templateContent.subject;
          mailOptions.text = templateContent.text;
          mailOptions.html = templateContent.html;
        }
      }

      // Send email
      const info = await this.transporter.sendMail(mailOptions);
      
      logger.info('Email sent successfully', {
        messageId: info.messageId,
        to: Array.isArray(to) ? to.join(', ') : to,
        subject,
      });

      return true;
    } catch (error) {
      logger.error('Error sending email:', error);
      return false;
    }
  }

  // Render email template
  private async renderTemplate(
    templateName: string,
    context: Record<string, any>
  ): Promise<EmailTemplate | null> {
    try {
      // In a real app, you would load templates from files or a database
      // For now, we'll use a simple object with some common templates
      const templates: Record<string, (context: any) => EmailTemplate> = {
        'welcome': (ctx) => ({
          subject: `Welcome to ${config.appName}!`,
          text: `Hello ${ctx.name || 'there'},\n\nWelcome to ${config.appName}! We're excited to have you on board.\n\n` +
            'If you have any questions, feel free to reply to this email.\n\n' +
            'Best regards,\nThe ${config.appName} Team',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h1 style="color: #333;">Welcome to ${config.appName}!</h1>
              <p>Hello ${ctx.name || 'there'},</p>
              <p>We're excited to have you on board. Your account has been successfully created.</p>
              ${ctx.verificationUrl ? 
                `<p>Please verify your email by clicking the button below:</p>
                <a href="${ctx.verificationUrl}" 
                   style="display: inline-block; padding: 10px 20px; background-color: #4CAF50; color: white; text-decoration: none; border-radius: 4px;">
                  Verify Email
                </a>` 
                : ''
              }
              <p>If you have any questions, feel free to reply to this email.</p>
              <p>Best regards,<br>The ${config.appName} Team</p>
            </div>
          `,
        }),
        'password-reset': (ctx) => ({
          subject: 'Password Reset Request',
          text: `Hello,\n\nYou recently requested to reset your password for your ${config.appName} account. ` +
            `Click the link below to reset it. This link will expire in 1 hour.\n\n` +
            `${ctx.resetUrl}\n\n` +
            'If you did not request a password reset, please ignore this email or contact support if you have questions.\n\n' +
            'Best regards,\nThe ${config.appName} Team',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h1 style="color: #333;">Password Reset Request</h1>
              <p>Hello,</p>
              <p>You recently requested to reset your password for your ${config.appName} account. ` +
              `Click the button below to reset it. This link will expire in 1 hour.</p>
              <a href="${ctx.resetUrl}" 
                 style="display: inline-block; padding: 10px 20px; background-color: #4CAF50; color: white; text-decoration: none; border-radius: 4px; margin: 20px 0;">
                Reset Password
              </a>
              <p>If you did not request a password reset, please ignore this email or contact support if you have questions.</p>
              <p>Best regards,<br>The ${config.appName} Team</p>
            </div>
          `,
        }),
        'order-confirmation': (ctx) => ({
          subject: `Order Confirmation #${ctx.orderNumber}`,
          text: `Hello ${ctx.customerName || 'Customer'},\n\nThank you for your order! Your order has been received and is being processed.\n\n` +
            `Order Number: ${ctx.orderNumber}\n` +
            `Order Date: ${new Date(ctx.orderDate).toLocaleDateString()}\n` +
            `Total Amount: ${ctx.currency || '$'}${ctx.totalAmount?.toFixed(2) || '0.00'}\n\n` +
            'You can view your order details and track its status by logging into your account.\n\n' +
            'If you have any questions, please contact our support team.\n\n' +
            'Best regards,\nThe ${config.appName} Team',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h1 style="color: #333;">Order Confirmation #${ctx.orderNumber}</h1>
              <p>Hello ${ctx.customerName || 'Customer'},</p>
              <p>Thank you for your order! Your order has been received and is being processed.</p>
              
              <div style="background-color: #f9f9f9; padding: 15px; border-radius: 4px; margin: 20px 0;">
                <h3 style="margin-top: 0;">Order Summary</h3>
                <p><strong>Order Number:</strong> ${ctx.orderNumber}</p>
                <p><strong>Order Date:</strong> ${new Date(ctx.orderDate).toLocaleDateString()}</p>
                <p><strong>Total Amount:</strong> ${ctx.currency || '$'}${ctx.totalAmount?.toFixed(2) || '0.00'}</p>
                ${ctx.trackingUrl ? 
                  `<p><a href="${ctx.trackingUrl}" style="color: #4CAF50;">Track Your Order</a></p>` : ''
                }
              </div>
              
              <p>You can view your order details and track its status by <a href="${ctx.orderUrl}" style="color: #4CAF50;">logging into your account</a>.</p>
              <p>If you have any questions, please contact our support team.</p>
              
              <p>Best regards,<br>The ${config.appName} Team</p>
            </div>
          `,
        }),
      };

      const templateFn = templates[templateName];
      if (!templateFn) {
        throw new Error(`Template '${templateName}' not found`);
      }

      return templateFn(context);
    } catch (error) {
      logger.error(`Error rendering email template '${templateName}':`, error);
      return null;
    }
  }
}

// Create a singleton instance
export const emailService = new EmailService();

export default emailService;
