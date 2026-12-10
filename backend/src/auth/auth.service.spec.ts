import { describe, it, expect } from '@jest/globals';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service.js';
import type { UserEntity } from '../users/user.entity.js';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const PLAIN_PASSWORD = 'MotDePasse123!';
const HASH = bcrypt.hashSync(PLAIN_PASSWORD, 12);

const activeGerant: UserEntity = {
  id: 1,
  email: 'gerant@smartcafe.fr',
  name: 'Admin Café',
  passwordHash: HASH,
  role: 'gerant',
  active: true,
  createdAt: new Date(),
};

const inactiveServeur: UserEntity = {
  id: 2,
  email: 'inactif@smartcafe.fr',
  name: 'Ancien Serveur',
  passwordHash: HASH,
  role: 'serveur',
  active: false,
  createdAt: new Date(),
};

// ── Stubs ─────────────────────────────────────────────────────────────────────

/**
 * AuthService attend Repository<UserEntity> — stub avec findOneBy({ email }).
 * On ignore le filtre (email) et on retourne le user configuré directement.
 */
function makeRepoStub(returnUser: UserEntity | null) {
  return {
    findOneBy: (_filter: object): Promise<UserEntity | null> =>
      Promise.resolve(returnUser),
  };
}

const jwtServiceStub = {
  sign: (_payload: object): string => 'fake.jwt.token',
} as unknown as JwtService;

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  describe('validateCredentials', () => {
    it('identifiants valides → retourne l\'utilisateur', async () => {
      const svc = new AuthService(makeRepoStub(activeGerant) as any, jwtServiceStub);
      const user = await svc.validateCredentials('gerant@smartcafe.fr', PLAIN_PASSWORD);
      expect(user.email).toBe('gerant@smartcafe.fr');
      expect(user.role).toBe('gerant');
    });

    it('mot de passe incorrect → UnauthorizedException', async () => {
      const svc = new AuthService(makeRepoStub(activeGerant) as any, jwtServiceStub);
      await expect(
        svc.validateCredentials('gerant@smartcafe.fr', 'mauvais_mot_de_passe'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('e-mail inconnu → UnauthorizedException (aucune fuite d\'info)', async () => {
      const svc = new AuthService(makeRepoStub(null) as any, jwtServiceStub);
      await expect(
        svc.validateCredentials('inconnu@smartcafe.fr', PLAIN_PASSWORD),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('compte désactivé → UnauthorizedException même avec bon mot de passe', async () => {
      const svc = new AuthService(makeRepoStub(inactiveServeur) as any, jwtServiceStub);
      await expect(
        svc.validateCredentials('inactif@smartcafe.fr', PLAIN_PASSWORD),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('registerClient', () => {
    it('rejects an email already used by a manager, case-insensitively', async () => {
      const repo = {findOneBy: async (filter:any) => {expect(filter.email).toBe(activeGerant.email); return activeGerant;}};
      const svc=new AuthService(repo as any,jwtServiceStub);
      await expect(svc.registerClient({name:'Test Client',email:' GERANT@SMARTCAFE.FR ',password:PLAIN_PASSWORD})).rejects.toThrow(ConflictException);
    });
    it('rejects an email already used by an admin, case-insensitively', async () => {
      const adminUser: UserEntity = { ...activeGerant, id: 9, email: 'admin@smartcafe.fr', role: 'admin' };
      const repo = {findOneBy: async (filter:any) => {expect(filter.email).toBe(adminUser.email); return adminUser;}};
      const svc=new AuthService(repo as any,jwtServiceStub);
      await expect(svc.registerClient({name:'Test Client',email:' ADMIN@SMARTCAFE.FR ',password:PLAIN_PASSWORD})).rejects.toThrow(ConflictException);
    });
    it('handles a concurrent UNIQUE constraint violation',async()=>{
      const repo={findOneBy:async()=>null,create:(v:any)=>v,save:async()=>{throw {driverError:{code:'ER_DUP_ENTRY'}};}};
      const svc=new AuthService(repo as any,jwtServiceStub);
      await expect(svc.registerClient({name:'Test Client',email:'client@example.test',password:PLAIN_PASSWORD})).rejects.toThrow(ConflictException);
    });
  });

  describe('createToken', () => {
    it('retourne un token signé (string non vide)', () => {
      const svc = new AuthService(makeRepoStub(activeGerant) as any, jwtServiceStub);
      const token = svc.createToken(activeGerant);
      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(0);
    });
  });
});
