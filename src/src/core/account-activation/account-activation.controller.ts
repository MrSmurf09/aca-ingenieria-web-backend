// libraries
import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

// services
import { AccountActivationService } from './account-activation.service';

// dto
import { ActivatedAccountResponseDto, ActivateAccountDto } from './dto/account-activation.dto';
import { CredentialAuthDto } from '../../common/dto/global.dto';

// decorator
import { Audit } from '../../common/decorators/audit.decorator';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// constant
import * as CONSTANTS_ENDPOINTS_ACTIVATION from './constants/account-activation.endpoints.json';
import * as CONSTANTS_AUDIT_ACTIVATION from './constants/account-activation.audit.json';
import * as CONSTANTS_GLOBAL_HEADERS from '../../common/constants/global/headers.json';
import { THROTTLE } from '../../common/constants/global/throttle.constants';

// Shares the `authentication` path with the other public routes; it lives in its own module because both the
// administrator's routes (user administration) and this public one use the same activation service.
@ApiTags(CONSTANTS_ENDPOINTS_ACTIVATION.CONTROLLER_PATH)
@Controller(CONSTANTS_ENDPOINTS_ACTIVATION.CONTROLLER_PATH)
export class AccountActivationController {
  constructor(private readonly accountActivationService: AccountActivationService) {}

  @Post(CONSTANTS_ENDPOINTS_ACTIVATION.ACTIVATE)
  @Idempotent()
  @Throttle(THROTTLE.AUTH)
  @Audit({ action: CONSTANTS_AUDIT_ACTIVATION.ACTIVATE, module: CONSTANTS_AUDIT_ACTIVATION.MODULE })
  @ApiSwaggerResponse(API_OPERATION.ACTIVATE, API_ERRORS.ACTIVATE)
  @ApiCreatedResponse({ type: ActivatedAccountResponseDto })
  activate(
    @Body() activateAccountDto: ActivateAccountDto,
    @Headers() credentialDto: CredentialAuthDto
  ): Promise<ActivatedAccountResponseDto> {
    return this.accountActivationService.activate(
      activateAccountDto.token,
      credentialDto[CONSTANTS_GLOBAL_HEADERS.credentialAuth] as string | undefined
    );
  }
}
