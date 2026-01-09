// @ts-nocheck
//=============================================================================
// PlayerMovement.js
//=============================================================================
// Plugin originally created by rmmzp
// Modified for Helltopia game
//=============================================================================

/*:
 * @target MZ
 * @plugindesc (v1.0.4) 8 direction movement and pixel movement for RPG Maker MZ.
 * @author gsioteam
 */

(function() {
    'use strict';

    //-----------------------------------------------------------------------------
    // Game_CharacterBase
    //
    // The superclass of Game_Character. It handles basic information, such as
    // coordinates and images, shared by all characters.

    const _Game_CharacterBase_isMoving = Game_CharacterBase.prototype.isMoving;
    Game_CharacterBase.prototype.isMoving = function() {
        return !!this._movePressing || _Game_CharacterBase_isMoving.call(this);
    };

    Game_CharacterBase.prototype._resetCachePosition = function() {
        this._posRecords = [];
    };

    Game_CharacterBase.prototype._recordPosition = function() {
        // Inicializar array si no existe
        if (!this._posRecords) {
            this._posRecords = [];
        }
        
        const recentPos = this._recentPosition();
        
        // Calcular distancia desde la última posición registrada
        const distance = function(pos1, pos2) {
            if (!pos1 || !pos2) return 0;
            const dx = pos1.x - pos2.x;
            const dy = pos1.y - pos2.y;
            return Math.sqrt(dx * dx + dy * dy);
        }(recentPos, this);
        
        // Si la distancia es muy grande, resetear el cache
        if (distance > 2) {
            this._resetCachePosition();
        } 
        // Si no hay posición reciente o la distancia es significativa, registrar
        else if (!recentPos || distance > 0.1) {
            this._posRecords.push({ x: this.x, y: this.y });
            
            // Mantener solo las últimas 10 posiciones
            while (this._posRecords.length > 10) {
                this._posRecords.shift();
            }
        }
    };
    
    Game_CharacterBase.prototype._lastPosition = function() {
        if (this._posRecords && this._posRecords.length > 0) {
            return this._posRecords[0];
        }
        return null;
    };
    
    Game_CharacterBase.prototype._recentPosition = function() {
        if (this._posRecords && this._posRecords.length > 0) {
            return this._posRecords[this._posRecords.length - 1];
        }
        return null;
    };


    //-----------------------------------------------------------------------------
    // Game_Player
    //
    // The game object class for the player. It contains event starting
    // determinants and map scrolling functions.

    const _Game_Player_checkEventTriggerThere = Game_Player.prototype.checkEventTriggerThere;
    Game_Player.prototype.checkEventTriggerThere = function() {
        // Alinear a tile grid antes de chequear eventos
        this._x = Math.round(this.x);
        this._y = Math.round(this.y);
        
        return _Game_Player_checkEventTriggerThere.call(this, ...arguments);
    };

    const _Game_Player_checkEventTriggerTouch = Game_Player.prototype.checkEventTriggerTouch;
    Game_Player.prototype.checkEventTriggerTouch = function(x, y) {
        // Solo activar evento si está cerca del tile (dentro de 0.3 unidades)
        const tileX = Math.round(x);
        const tileY = Math.round(y);
        
        if (Math.abs(tileX - x) < 0.3 && Math.abs(tileY - y) < 0.3) {
            return _Game_Player_checkEventTriggerTouch.call(this, tileX, tileY);
        }
        
        return false;
    };

    Game_Player.prototype.updateDashing = function() {
        // Solo permite dash si no se está presionando movimiento
        if ((this.isMoving() && !this._movePressing) || 
            !this.canMove() || 
            this.isInVehicle() || 
            $gameMap.isDashDisabled()) {
            this._dashing = false;
        } else {
            this._dashing = this.isDashButtonPressed() || $gameTemp.isDestinationValid();
        }
    };

    Game_Player.prototype.moveByInput = function() {
        // Condición para permitir movimiento:
        // 1. No se está moviendo O se está presionando movimiento
        // 2. Puede moverse
        if ((!this.isMoving() || this._movePressing) && this.canMove()) {
            let direction = Input.dir8; // Obtiene dirección de 8 vías
            
            if (direction > 0) {
                // Limpia destino si existe
                $gameTemp.clearDestination();
                
                // Si no se estaba presionando movimiento, resetea posiciones cache
                if (!this._movePressing) {
                    this._resetCachePosition();
                    
                    // También resetea para los followers
                    const followers = this._followers._data;
                    for (let follower of followers) {
                        follower._resetCachePosition();
                    }
                }
                
                // Intenta mover
                this.setMovementSuccess(false);
                direction = this._moveByInput(direction);
                
                if (direction > 0) {
                    this.setDirection(direction);
                }
                
                // Si el movimiento fue exitoso
                if (this.isMovementSucceeded()) {
                    this._followersMove(0); // Mueve followers inmediatamente
                    this._movePressing = true;
                } else {
                    this._followersMove(2); // Para followers
                    this._movePressing = false;
                    this.checkEventTriggerTouchFront(direction);
                }
                
                return;
            }
            
            // Si hay un destino válido (click en mapa)
            if ($gameTemp.isDestinationValid()) {
                this._x = Math.round(this._x);
                this._y = Math.round(this._y);
                
                const destX = $gameTemp.destinationX();
                const destY = $gameTemp.destinationY();
                const moveDir = this.findDirectionTo(destX, destY);
                
                if (moveDir > 0) {
                    this.executeMove(moveDir);
                }
                
                this._followersMove(1); // Mueve followers hacia destino
                return;
            }
        }
        
        // Si no puede moverse o no hay input
        this._followersMove(2); // Para followers
        this._movePressing = false;
    };

    Game_Player.prototype._moveByInput = function(direction) {
        const tileX = Math.round(this._x);
        const tileY = Math.round(this._y);
        const speed = this.distancePerFrame();
        
        // Funciones helper para verificar colisiones
        const canPassDown = (offsetX = 0) => {
            return this.canPass(
                tileX + offsetX,
                Math.floor(this._y + speed),
                2 // Dirección abajo
            );
        };
        
        const canPassUp = (offsetX = 0) => {
            return this.canPass(
                tileX + offsetX,
                Math.ceil(this._y - speed),
                8 // Dirección arriba
            );
        };
        
        const canPassLeft = (offsetY = 0) => {
            return this.canPass(
                Math.ceil(this._x - speed),
                tileY + offsetY,
                4 // Dirección izquierda
            );
        };
        
        const canPassRight = (offsetY = 0) => {
            return this.canPass(
                Math.floor(this._x + speed),
                tileY + offsetY,
                6 // Dirección derecha
            );
        };
        
        // Función para incrementar pasos cuando cruza un tile
        const incrementIfCrossedTile = () => {
            this.increaseSteps();
            this.checkEventTriggerHere([1, 2]); // Trigger de eventos
        };
        
        // Manejo de las 8 direcciones
        switch (direction) {
            //-------------------------------------------------------------------
            // DIAGONAL ABAJO-IZQUIERDA (1)
            //-------------------------------------------------------------------
            case 1: {
                const canLeft = canPassLeft();
                const canDown = canPassDown();
                
                if (canLeft && canDown) {
                    if (canPassLeft(1)) {
                        this.setMovementSuccess(true);
                        const diagonalSpeed = speed / Math.SQRT2; // Velocidad diagonal
                        
                        // Mover en diagonal
                        this._y += diagonalSpeed;
                        this._x -= diagonalSpeed;
                        
                        // Si cruzó un tile, incrementar pasos
                        if (Math.round(this._y) > tileY || Math.round(this._x) < tileX) {
                            incrementIfCrossedTile();
                        }
                        
                        return 2; // Dirección resultante
                    }
                    
                    // Si no puede moverse diagonal completo, intenta horizontal o vertical
                    return (this.x - tileX < tileY - this.y) ? 
                           this._moveByInput(4) : // Izquierda
                           this._moveByInput(2);  // Abajo
                }
                
                if (canLeft) return this._moveByInput(4);
                if (canDown) return this._moveByInput(2);
                
                direction = 2; // Fallback a abajo
                break;
            }
            
            //-------------------------------------------------------------------
            // DIAGONAL ABAJO-DERECHA (3)
            //-------------------------------------------------------------------
            case 3: {
                const canRight = canPassRight();
                const canDown = canPassDown();
                
                if (canRight && canDown) {
                    if (canPassRight(1)) {
                        this.setMovementSuccess(true);
                        const diagonalSpeed = speed / Math.SQRT2;
                        
                        this._y += diagonalSpeed;
                        this._x += diagonalSpeed;
                        
                        if (Math.round(this._y) > tileY || Math.round(this._x) > tileX) {
                            incrementIfCrossedTile();
                        }
                        
                        return 2;
                    }
                    
                    return (tileX - this.x < tileY - this.y) ? 
                           this._moveByInput(6) : // Derecha
                           this._moveByInput(2);  // Abajo
                }
                
                if (canRight) return this._moveByInput(6);
                if (canDown) return this._moveByInput(2);
                
                direction = 2;
                break;
            }
            
            //-------------------------------------------------------------------
            // DIAGONAL ARRIBA-IZQUIERDA (7)
            //-------------------------------------------------------------------
            case 7: {
                const canLeft = canPassLeft();
                const canUp = canPassUp();
                
                if (canLeft && canUp) {
                    if (canPassLeft(-1)) {
                        this.setMovementSuccess(true);
                        const diagonalSpeed = speed / Math.SQRT2;
                        
                        this._y -= diagonalSpeed;
                        this._x -= diagonalSpeed;
                        
                        if (Math.round(this._y) < tileY || Math.round(this._x) < tileX) {
                            incrementIfCrossedTile();
                        }
                        
                        return 8;
                    }
                    
                    return (this.x - tileX < this.y - tileY) ? 
                           this._moveByInput(4) : // Izquierda
                           this._moveByInput(8);  // Arriba
                }
                
                if (canLeft) return this._moveByInput(4);
                if (canUp) return this._moveByInput(8);
                
                direction = 8;
                break;
            }
            
            //-------------------------------------------------------------------
            // DIAGONAL ARRIBA-DERECHA (9)
            //-------------------------------------------------------------------
            case 9: {
                const canRight = canPassRight();
                const canUp = canPassUp();
                
                if (canRight && canUp) {
                    if (canPassRight(-1)) {
                        this.setMovementSuccess(true);
                        const diagonalSpeed = speed / Math.SQRT2;
                        
                        this._y -= diagonalSpeed;
                        this._x += diagonalSpeed;
                        
                        if (Math.round(this._y) < tileY || Math.round(this._x) > tileX) {
                            incrementIfCrossedTile();
                        }
                        
                        return 8;
                    }
                    
                    return (tileX - this.x < this.y - tileY) ? 
                           this._moveByInput(6) : // Derecha
                           this._moveByInput(8);  // Arriba
                }
                
                if (canRight) return this._moveByInput(6);
                if (canUp) return this._moveByInput(8);
                
                direction = 8;
                break;
            }
            
            //-------------------------------------------------------------------
            // ABAJO (2) - Movimiento vertical puro
            //-------------------------------------------------------------------
            case 2:
                if (canPassDown()) {
                    this.setMovementSuccess(true);
                    this._y += speed;
                    
                    // Si cruzó un tile verticalmente
                    if (Math.round(this._y) > tileY) {
                        incrementIfCrossedTile();
                    }
                    
                    // Ajustar X si está desalineado
                    if ((this._x > tileX && !canPassDown(1)) || 
                        (this._x < tileX && !canPassDown(-1))) {
                        this._x = tileX;
                    }
                    
                    return direction;
                }
                break;
            
            //-------------------------------------------------------------------
            // ARRIBA (8) - Movimiento vertical puro
            //-------------------------------------------------------------------
            case 8:
                if (canPassUp()) {
                    this.setMovementSuccess(true);
                    this._y -= speed;
                    
                    if (Math.round(this._y) < tileY) {
                        incrementIfCrossedTile();
                    }
                    
                    if ((this._x > tileX && !canPassUp(1)) || 
                        (this._x < tileX && !canPassUp(-1))) {
                        this._x = tileX;
                    }
                    
                    return direction;
                }
                break;
            
            //-------------------------------------------------------------------
            // IZQUIERDA (4) - Movimiento horizontal puro
            //-------------------------------------------------------------------
            case 4:
                if (canPassLeft()) {
                    this.setMovementSuccess(true);
                    this._x -= speed;
                    
                    if (Math.round(this._x) < tileX) {
                        incrementIfCrossedTile();
                    }
                    
                    if ((this._y > tileY && !canPassLeft(1)) || 
                        (this._y < tileY && !canPassLeft(-1))) {
                        this._y = tileY;
                    }
                    
                    return direction;
                }
                break;
            
            //-------------------------------------------------------------------
            // DERECHA (6) - Movimiento horizontal puro
            //-------------------------------------------------------------------
            case 6:
                if (canPassRight()) {
                    this.setMovementSuccess(true);
                    this._x += speed;
                    
                    if (Math.round(this._x) > tileX) {
                        incrementIfCrossedTile();
                    }
                    
                    if ((this._y > tileY && !canPassRight(1)) || 
                        (this._y < tileY && !canPassRight(-1))) {
                        this._y = tileY;
                    }
                    
                    return direction;
                }
                break;
        }
        
        return direction;
    };

    Game_Player.prototype._followersMove = function(mode) {
        // Graba la posición actual
        this._recordPosition();
        
        const followers = this._followers._data;
        
        if (mode === 0) {
            // Modo 0: Mover followers inmediatamente (pixel movement)
            for (let i = followers.length - 1; i >= 0; i--) {
                const target = (i > 0 ? followers[i - 1] : $gamePlayer)._lastPosition();
                
                if (target) {
                    const follower = followers[i];
                    
                    // Determinar dirección basada en posición relativa
                    if (Math.abs(target.y - follower._y) > Math.abs(target.x - follower._x)) {
                        if (target.y > follower._y) {
                            follower.setDirection(2); // Abajo
                        } else if (target.y < follower._y) {
                            follower.setDirection(8); // Arriba
                        }
                    } else {
                        if (target.x > follower._x) {
                            follower.setDirection(6); // Derecha
                        } else if (target.x < follower._x) {
                            follower.setDirection(4); // Izquierda
                        }
                    }
                    
                    // Mover follower a la posición target
                    follower._x = target.x;
                    follower._y = target.y;
                    follower._movePressing = true;
                    follower._recordPosition();
                }
            }
        } else {
            // Modo 1 o 2: Parar o alinear followers
            for (let follower of followers) {
                if (mode === 1) {
                    // Alinear a tile grid
                    follower._x = Math.round(follower.x);
                    follower._y = Math.round(follower.y);
                }
                
                follower._movePressing = false;
                follower._recordPosition();
            }
        }
    };

    Game_Player.prototype.checkEventTriggerHere = function(triggers) {
        if (this.canStartLocalEvents()) {
            // Usar posición redondeada para eventos
            const x = Math.round(this.x);
            const y = Math.round(this.y);
            this.startMapEvent(x, y, triggers, false);
        }
    };


    //-----------------------------------------------------------------------------
    // Game_Character
    //
    // The superclass of Game_Player, Game_Follower, GameVehicle, and Game_Event.

    const _Game_Character_processMoveCommand = Game_Character.prototype.processMoveCommand;
    Game_Character.prototype.processMoveCommand = function() {
        // Resetear estado de movimiento presionado y alinear a grid
        this._movePressing = false;
        this._x = Math.round(this.x);
        this._y = Math.round(this.y);
        
        return _Game_Character_processMoveCommand.call(this, ...arguments);
    };
})()

