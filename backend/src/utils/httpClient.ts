import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import { logger } from './logger';
import { v4 as uuidv4 } from 'uuid';

// Interface for HTTP client options
interface HttpClientOptions {
  baseURL?: string;
  timeout?: number;
  headers?: Record<string, string>;
  withCredentials?: boolean;
  maxRedirects?: number;
}

// Interface for HTTP request options
export interface HttpRequestOptions extends AxiosRequestConfig {
  id?: string;
  retry?: number;
  timeout?: number;
  logRequest?: boolean;
  logResponse?: boolean;
  logError?: boolean;
}

// Interface for HTTP response
export interface HttpResponse<T = any> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
  request: {
    method?: string;
    url?: string;
    headers?: Record<string, string>;
    data?: any;
  };
}

// Interface for HTTP error
export class HttpError extends Error {
  status: number;
  code?: string;
  response?: HttpResponse;
  request?: any;
  config: HttpRequestOptions;

  constructor(
    message: string,
    status: number,
    code?: string,
    response?: HttpResponse,
    request?: any,
    config: HttpRequestOptions = {}
  ) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.response = response;
    this.request = request;
    this.config = config;
  }
}

/**
 * HTTP client for making API requests
 */
class HttpClient {
  private instance: AxiosInstance;
  private defaultOptions: HttpRequestOptions;

  constructor(options: HttpClientOptions = {}) {
    this.instance = axios.create({
      baseURL: options.baseURL,
      timeout: options.timeout || 30000, // 30 seconds default timeout
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...options.headers,
      },
      maxRedirects: options.maxRedirects || 5,
      withCredentials: options.withCredentials || false,
      validateStatus: (status) => status < 500, // Reject only if status is greater than or equal to 500
    });

    // Set default options
    this.defaultOptions = {
      retry: 0,
      logRequest: true,
      logResponse: true,
      logError: true,
    };

    // Add request interceptor
    this.instance.interceptors.request.use(
      (config: any) => {
        const requestId = config.headers['X-Request-Id'] || uuidv4();
        config.headers['X-Request-Id'] = requestId;
        config.metadata = { startTime: Date.now() };
        
        if (config.logRequest !== false) {
          logger.http(`Request: ${config.method?.toUpperCase()} ${config.url}`, {
            method: config.method,
            url: config.url,
            headers: config.headers,
            params: config.params,
            data: config.data,
            requestId,
          });
        }
        
        return config;
      },
      (error) => {
        if (error.config?.logError !== false) {
          logger.error('Request error:', error);
        }
        return Promise.reject(error);
      }
    );

    // Add response interceptor
    this.instance.interceptors.response.use(
      (response: any) => {
        const { config, status, statusText, headers, data } = response;
        const endTime = Date.now();
        const duration = endTime - (config.metadata?.startTime || endTime);
        
        if (config.logResponse !== false) {
          logger.http(
            `Response: ${config.method?.toUpperCase()} ${config.url} ${status} (${duration}ms)`,
            {
              status,
              statusText,
              headers,
              data,
              duration: `${duration}ms`,
              requestId: config.headers['X-Request-Id'],
            }
          );
        }
        
        return response;
      },
      async (error: AxiosError) => {
        const { config, response, request, code } = error;
        const endTime = Date.now();
        const duration = endTime - (config?.metadata?.startTime || endTime);
        
        // Create error response
        const errorResponse: HttpError = new HttpError(
          error.message,
          response?.status || 500,
          code,
          response ? {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers as Record<string, string>,
            data: response.data,
            request: {
              method: config?.method,
              url: config?.url,
              headers: config?.headers,
              data: config?.data,
            },
          } : undefined,
          request,
          config || {}
        );
        
        // Log error if not explicitly disabled
        if (config?.logError !== false) {
          logger.error(
            `Request failed: ${config?.method?.toUpperCase()} ${config?.url} ${response?.status || 'N/A'} (${duration}ms)`,
            {
              error: error.message,
              status: response?.status,
              statusText: response?.statusText,
              code,
              duration: `${duration}ms`,
              requestId: config?.headers?.['X-Request-Id'],
              stack: error.stack,
            }
          );
        }
        
        // Handle retry logic
        const retry = config?.retry ?? this.defaultOptions.retry ?? 0;
        const shouldRetry = retry > 0 && this.isRetryable(error);
        
        if (shouldRetry) {
          // Calculate delay with exponential backoff
          const delay = this.calculateRetryDelay(
            config.retryCount || 0,
            config.retryDelay || 1000,
            config.retryMaxDelay
          );
          
          // Update config for retry
          const retryConfig = {
            ...config,
            retry: retry - 1,
            retryCount: (config.retryCount || 0) + 1,
            retryDelay: delay,
            timeout: config.timeout || this.instance.defaults.timeout,
          };
          
          // Wait before retrying
          await new Promise((resolve) => setTimeout(resolve, delay));
          
          // Retry the request
          return this.instance.request(retryConfig);
        }
        
        return Promise.reject(errorResponse);
      }
    );
  }
  
  /**
   * Check if a request should be retried based on the error
   */
  private isRetryable(error: AxiosError): boolean {
    // Don't retry if it's not an Axios error
    if (!error.isAxiosError) return false;
    
    // Retry on network errors
    if (!error.response) return true;
    
    // Retry on server errors (5xx) and too many requests (429)
    const status = error.response.status;
    return status >= 500 || status === 429;
  }
  
  /**
   * Calculate retry delay with exponential backoff and jitter
   */
  private calculateRetryDelay(
    attempt: number,
    baseDelay: number,
    maxDelay?: number
  ): number {
    const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay || Infinity);
    // Add jitter (0.5 to 1.5 of the delay)
    return delay * (0.5 + Math.random());
  }
  
  /**
   * Set default options for all requests
   */
  public setDefaultOptions(options: Partial<HttpRequestOptions>): void {
    this.defaultOptions = {
      ...this.defaultOptions,
      ...options,
    };
  }
  
  /**
   * Make an HTTP request
   */
  public async request<T = any>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
    const config: HttpRequestOptions = {
      ...this.defaultOptions,
      ...options,
      headers: {
        ...this.instance.defaults.headers.common,
        ...(options.headers || {}),
      },
    };
    
    try {
      const response = await this.instance.request<T>(config);
      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers as Record<string, string>,
        data: response.data,
        request: {
          method: config.method,
          url: config.url,
          headers: config.headers as Record<string, string>,
          data: config.data,
        },
      };
    } catch (error: any) {
      // Re-throw the error with additional context
      if (error instanceof HttpError) {
        throw error;
      }
      
      throw new HttpError(
        error.message || 'Request failed',
        error.response?.status || 500,
        error.code,
        error.response ? {
          status: error.response.status,
          statusText: error.response.statusText,
          headers: error.response.headers as Record<string, string>,
          data: error.response.data,
          request: {
            method: config.method,
            url: config.url,
            headers: config.headers as Record<string, string>,
            data: config.data,
          },
        } : undefined,
        error.request,
        config
      );
    }
  }
  
  /**
   * Make a GET request
   */
  public get<T = any>(
    url: string,
    params?: any,
    options: Omit<HttpRequestOptions, 'method' | 'url' | 'params'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'GET',
      url,
      params,
      ...options,
    });
  }
  
  /**
   * Make a POST request
   */
  public post<T = any>(
    url: string,
    data?: any,
    options: Omit<HttpRequestOptions, 'method' | 'url' | 'data'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'POST',
      url,
      data,
      ...options,
    });
  }
  
  /**
   * Make a PUT request
   */
  public put<T = any>(
    url: string,
    data?: any,
    options: Omit<HttpRequestOptions, 'method' | 'url' | 'data'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'PUT',
      url,
      data,
      ...options,
    });
  }
  
  /**
   * Make a PATCH request
   */
  public patch<T = any>(
    url: string,
    data?: any,
    options: Omit<HttpRequestOptions, 'method' | 'url' | 'data'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'PATCH',
      url,
      data,
      ...options,
    });
  }
  
  /**
   * Make a DELETE request
   */
  public delete<T = any>(
    url: string,
    options: Omit<HttpRequestOptions, 'method' | 'url'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'DELETE',
      url,
      ...options,
    });
  }
  
  /**
   * Make a HEAD request
   */
  public head<T = any>(
    url: string,
    options: Omit<HttpRequestOptions, 'method' | 'url'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'HEAD',
      url,
      ...options,
    });
  }
  
  /**
   * Make an OPTIONS request
   */
  public options<T = any>(
    url: string,
    options: Omit<HttpRequestOptions, 'method' | 'url'> = {}
  ): Promise<HttpResponse<T>> {
    return this.request<T>({
      method: 'OPTIONS',
      url,
      ...options,
    });
  }
}

// Create a default HTTP client instance
export const httpClient = new HttpClient();

export default httpClient;
