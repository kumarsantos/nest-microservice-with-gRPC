import { All, Controller, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Public } from 'src/auth/decorators/public.decorator';
import type { Request, Response } from 'express';
import { JwtGuard } from 'src/auth/guards/jwt.guard';
import axios, { AxiosError, AxiosRequestConfig } from 'axios';

@Controller()
@UseGuards(ThrottlerGuard) // rate limit on every request
export class GatewayController {
  // register and login are public- no token needed
  @All('api/auth/register')
  @Public()
  proxyRegister(@Req() req: Request, @Res() res: Response) {
    return this.proxy(req, res, process.env.AUTH_SERVICE_URL!);
  }

  // register and login are public- no token needed
  @All('api/auth/login')
  @Public()
  proxyLogin(@Req() req: Request, @Res() res: Response) {
    return this.proxy(req, res, process.env.AUTH_SERVICE_URL!);
  }

  // all other auth routes require a valid token
  @All('api/auth{/*path}')
  @UseGuards(JwtGuard)
  proxyAuth(@Req() req: Request, @Res() res: Response) {
    return this.proxy(req, res, process.env.AUTH_SERVICE_URL!);
  }

  // all profile routes require a valid token

  @All('api/profile{/*path}')
  @UseGuards(JwtGuard)
  proxyProfile(@Req() req: Request, @Res() res: Response) {
    return this.proxy(req, res, process.env.PROFILE_SERVICE_URL!);
  }

  private async proxy(
    req: Request,
    res: Response,
    serviceUrl: string,
  ): Promise<Response> {
    try {
      const url = `${serviceUrl}${req.originalUrl}`;

      const headers = {
        ...(req.headers.authorization && {
          authorization: req.headers.authorization,
        }),
        ...(req.headers['content-type'] && {
          'content-type': req.headers['content-type'],
        }),
        ...(req.headers.accept && { accept: req.headers.accept }),
      };

      const config: AxiosRequestConfig = {
        method: req.method,
        url,
        data: req.body as unknown,
        headers,
        timeout: 10_000,
        validateStatus: () => true,
      };

      const response = await axios.request(config);

      // Forward downstream response headers if required
      return res.status(response.status).json(response.data);
    } catch (error: any) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;

        if (axiosError.response) {
          return res
            .status(axiosError.response.status)
            .json(axiosError.response.data);
        }

        return res.status(502).json({
          message: 'Downstream service unavailable',
        });
      }

      return res.status(500).json({
        message: 'Internal Gateway Error',
      });
    }
  }
}
