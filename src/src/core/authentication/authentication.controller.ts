// libraries
import { Controller, Get, Post, Body, Headers, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';

// services
import { AuthenticationService } from './authentication.service';

// decorator
import { AllowPendingPasswordChange } from '../../common/decorators/allow-pending-password-change.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// documentation
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';

// interface
import { MfaRequiredResponse } from '../mfa/mfa.interface';
import {
  LoginResponse,
  RefreshResponse,
  ValidateEmailResponse,
  ValidateSessionResponse,
} from './authentication.interface';

// dto
import {
  ChangePasswordCredentialDto,
  MfaVerifyDto,
  RefreshTokenDto,
  ValidateEmailDto,
  VerificationCodeDto,
} from './dto/authentication.dto';
import { CredentialAuthDto, CredentialIdentifierDto } from '../../common/dto/global.dto';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// constant
import { THROTTLE } from '../../common/constants/global/throttle.constants';
import * as CONSTANTS_GLOBAL_HEADERS from '../../common/constants/global/headers.json';
import * as CONSTANTS_HEADERS from './constants/headers.json';
import * as CONSTANTS_ENDPOINTS_AUTHENTICATION from './constants/authentication.endpoints.json';
import * as CONSTANTS_AUDIT_AUTHENTICATION from './constants/authentication.audit.json';
import * as CONSTANTS_AUDIT_MFA from '../mfa/constants/mfa.audit.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_AUTHENTICATION.CONTROLLER_PATH;

// login and verification-code answer one of three shapes: the session, false (wrong credentials, so an account is
// not revealed) or the second-factor challenge.
const LOGIN_ANSWER = {
  schema: {
    oneOf: [
      { $ref: getSchemaPath(LoginResponse) },
      { $ref: getSchemaPath(MfaRequiredResponse) },
      { type: 'boolean', enum: [false], description: 'Wrong credentials.' },
    ],
  },
};

@ApiTags(CONTROLLER_PATH)
@ApiExtraModels(LoginResponse, MfaRequiredResponse)
@Controller(CONTROLLER_PATH)
export class AuthenticationController {
  constructor(private readonly authenticationService: AuthenticationService) {}

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.VALIDATE_EMAIL)
  @Throttle(THROTTLE.SENSITIVE)
  @ApiSwaggerResponse(API_OPERATION.VALIDATE_EMAIL, API_ERRORS.VALIDATE_EMAIL)
  @ApiCreatedResponse({ type: ValidateEmailResponse })
  validateEmail(@Body() validateEmailDto: ValidateEmailDto) {
    return this.authenticationService.validateEmail(validateEmailDto.email);
  }

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.VERIFICATION_CODE)
  @Throttle(THROTTLE.AUTH)
  @ApiSwaggerResponse(API_OPERATION.VERIFICATION_CODE, API_ERRORS.VERIFICATION_CODE)
  @ApiCreatedResponse(LOGIN_ANSWER)
  verificationCode(
    @Body() verificationCodeDto: VerificationCodeDto,
    @Headers() credentialIdentifierDto: CredentialIdentifierDto
  ) {
    return this.authenticationService.verifyCode(
      credentialIdentifierDto[CONSTANTS_GLOBAL_HEADERS.credentialIdentifier] as string | undefined,
      verificationCodeDto.code
    );
  }

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.LOGIN)
  @Throttle(THROTTLE.AUTH)
  @Audit({ action: CONSTANTS_AUDIT_AUTHENTICATION.LOGIN, module: CONSTANTS_AUDIT_AUTHENTICATION.MODULE })
  @ApiSwaggerResponse(API_OPERATION.LOGIN, API_ERRORS.LOGIN)
  @ApiCreatedResponse(LOGIN_ANSWER)
  login(@Body() validateEmailDto: ValidateEmailDto, @Headers() credentialAuthDto: CredentialAuthDto) {
    return this.authenticationService.login(
      validateEmailDto.email,
      credentialAuthDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined
    );
  }

  // Not @Idempotent: the answer holds a token pair, and a stored replay would hand it out again.
  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.MFA)
  @Throttle(THROTTLE.AUTH)
  @Audit({ action: CONSTANTS_AUDIT_MFA.MFA_VERIFY, module: CONSTANTS_AUDIT_MFA.MODULE })
  @ApiSwaggerResponse(API_OPERATION.MFA, API_ERRORS.MFA)
  @ApiCreatedResponse({
    schema: {
      oneOf: [{ $ref: getSchemaPath(LoginResponse) }, { type: 'boolean', enum: [false], description: 'Wrong code.' }],
    },
  })
  verifyMfa(@Body() mfaVerifyDto: MfaVerifyDto) {
    return this.authenticationService.verifyMfa(mfaVerifyDto.challengeToken, mfaVerifyDto.code);
  }

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.REFRESH)
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_AUTHENTICATION.REFRESH, module: CONSTANTS_AUDIT_AUTHENTICATION.MODULE })
  @ApiSwaggerResponse(API_OPERATION.REFRESH, API_ERRORS.REFRESH)
  @ApiCreatedResponse({ type: RefreshResponse })
  refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authenticationService.refresh(refreshTokenDto.refreshToken);
  }

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.LOGOUT)
  @AllowPendingPasswordChange()
  @Audit({ action: CONSTANTS_AUDIT_AUTHENTICATION.LOGOUT, module: CONSTANTS_AUDIT_AUTHENTICATION.MODULE })
  @ApiSwaggerResponse(API_OPERATION.LOGOUT, API_ERRORS.LOGOUT)
  @ApiCreatedResponse({ type: Boolean })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  logout(@CurrentUser() user: AuthenticatedUser, @Body() refreshTokenDto: RefreshTokenDto) {
    return this.authenticationService.logout(user, refreshTokenDto.refreshToken);
  }

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.CHANGE_PASSWORD)
  @AllowPendingPasswordChange()
  @Idempotent()
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_AUTHENTICATION.CHANGE_PASSWORD, module: CONSTANTS_AUDIT_AUTHENTICATION.MODULE })
  @ApiSwaggerResponse(API_OPERATION.CHANGE_PASSWORD, API_ERRORS.CHANGE_PASSWORD)
  @ApiCreatedResponse({ type: Boolean })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  changePassword(@CurrentUser() user: AuthenticatedUser, @Headers() credentialDto: ChangePasswordCredentialDto) {
    return this.authenticationService.changePassword(
      user,
      credentialDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined,
      credentialDto[CONSTANTS_HEADERS.credentialBeforeAuth] as string | undefined
    );
  }

  @Post(CONSTANTS_ENDPOINTS_AUTHENTICATION.RECOVER_PASSWORD)
  @AllowPendingPasswordChange()
  @Idempotent()
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_AUTHENTICATION.RECOVER_PASSWORD, module: CONSTANTS_AUDIT_AUTHENTICATION.MODULE })
  @ApiSwaggerResponse(API_OPERATION.RECOVER_PASSWORD, API_ERRORS.RECOVER_PASSWORD)
  @ApiCreatedResponse({ type: Boolean })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  recoverPassword(@CurrentUser() user: AuthenticatedUser, @Headers() credentialDto: CredentialAuthDto) {
    return this.authenticationService.recoverPassword(
      user,
      credentialDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined
    );
  }

  @Get(CONSTANTS_ENDPOINTS_AUTHENTICATION.VALIDATE_SESSION)
  @AllowPendingPasswordChange()
  @ApiSwaggerResponse(API_OPERATION.VALIDATE_SESSION, API_ERRORS.VALIDATE_SESSION)
  @ApiOkResponse({ type: ValidateSessionResponse })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  validateSession(): { status: true } {
    return this.authenticationService.validateSession();
  }
}
