// @ts-nocheck
//=============================================================================
// MessageTextSound.js
//=============================================================================
// Copyright (c) 2026 Mr Paul
// Plugin created specifically for Helltopia game
//=============================================================================

/*:
 * @target MZ
 * @plugindesc Añade efectos de sonido cuando el texto se escribe
 * @author Mr Paul
 * @url
 * 
 * @help [Version 1.0.1] Refactorizado y optimizado
 * [Version 1.0.0] Plugin Lanzado
 * Este plugin añade sonidos cuando aparece un texto en los diálogos.
 * 
 * @param soundEffect
 * @text Efecto de Sonido
 * @desc El sonido que se reproducirá (ej: Cursor1)
 * @default Cursor1
 * 
 * @param volume
 * @text Volumen
 * @desc Volumen del sonido (0-100)
 * @type number
 * @min 0
 * @max 100
 * @default 80
 * 
 * @param pitch
 * @text Tono
 * @desc Tono del sonido (50-150)
 * @type number
 * @min 50
 * @max 150
 * @default 100
 * 
 * @param frequency
 * @text Frecuencia
 * @desc Controla la frecuencia de los sonidos (menor = más frecuente)
 * @type number
 * @min 0
 * @default 2
 * 
 * @command changeSound
 * @desc Establece un nuevo efecto de sonido a partir de este comando.
 * @arg soundEffect
 * @text Efecto de Sonido
 * @desc El nuevo efecto de sonido (ej: Cursor2)
 * @default Cursor2
*/

(function() {
    'use strict';

    const pluginName = "MessageTextSound";
    const params = PluginManager.parameters(pluginName);

    //-----------------------------------------------------------------------------
    // Parámetros

    let soundEffect = params['soundEffect'] || 'Cursor1';
    const volume = Number(params['volume']) || 80;
    const pitch = Number(params['pitch']) || 100;
    const maxFrequency = Number(params['frequency']) || 2;

    // Contador de frecuencia de reproducción del sonido
    let frequency = 0;

    //-----------------------------------------------------------------------------
    // Funciones

    function canPlaySound() {
        if (frequency > 0) {
            frequency--;
            return false;
        }

        frequency = maxFrequency;
        return true;
    }

    //-----------------------------------------------------------------------------
    // PluginManager
    //
    // The static class that manages the plugins.

    PluginManager.registerCommand(pluginName, "changeSound", args => {
        const newSound = args.soundEffect;
        if (newSound) soundEffect = newSound;
    });
    
    //-----------------------------------------------------------------------------
    // Window_Message
    //
    // The window for displaying text messages.

    const _Window_Message_updateMessage = Window_Message.prototype.updateMessage;
    Window_Message.prototype.updateMessage = function() {
        const result = _Window_Message_updateMessage.call(this);
        if (this._textState) {
            if (this._textState.index > 0) {
                if (canPlaySound()) this.playCharSound();
            }
        }
        return result;
    };

    
    Window_Message.prototype.playCharSound = function() {
        const se = { name: soundEffect, pan: 0, pitch: pitch, pos: 0, volume: volume };
        AudioManager.playSe(se);
    }

})();