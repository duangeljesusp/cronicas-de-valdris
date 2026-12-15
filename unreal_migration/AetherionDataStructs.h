// ============================================================================
// Aetherion: Crónicas de Valdris — Unreal Engine 5.9 DataTable C++ Structs
// ============================================================================
// Drop this header into Source/Aetherion/Public/Data/AetherionDataStructs.h
// and import JSON files exported from GET /api/world/catalog (tables.*)
// directly into Unreal Engine 5.9 UDataTable assets.
//
// Coordinates in JSON are pre-scaled to Unreal centimeters (1m = 100 uu).
// Compatible with Gameplay Ability System (GAS), Enhanced Input, and
// Replication Graph / Iris in Unreal Engine 5.9.
// ============================================================================

#pragma once

#include "CoreMinimal.h"
#include "Engine/DataTable.h"
#include "AetherionDataStructs.generated.h"

USTRUCT(BlueprintType)
struct AETHERION_API FAetherionClassRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    FText DisplayName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    FText Title;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    FString Role;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    bool IsHybrid = false;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    FString HybridOrigin;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    FName CombatStyle = TEXT("melee");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Class")
    FName PrimaryStat = TEXT("strength");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Attributes")
    int32 BaseStrength = 10;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Attributes")
    int32 BaseAgility = 10;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Attributes")
    int32 BaseIntelligence = 10;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Attributes")
    int32 BaseVitality = 10;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float BaseMoveSpeedCmPerSec = 640.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float AttackRangeCm = 300.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float AttackCooldownSec = 0.9f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    TArray<FName> SkillRowNames;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Assets")
    FString SkeletalMeshAssetHint;
};

USTRUCT(BlueprintType)
struct AETHERION_API FAetherionSkillRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Skill")
    FText DisplayName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Skill")
    FName ClassRowName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Input")
    FString Hotkey;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    float ManaCost = 10.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    float CooldownSec = 4.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float RangeCm = 350.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float AoeRadiusCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float DamageMultiplier = 1.5f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float BonusFlatDamage = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    FName EffectType = TEXT("single_burst");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    float BuffDurationSec = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    float DefenseBonus = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|GAS")
    float HealAmount = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|VFX")
    FString VfxHexColor = TEXT("#38bdf8");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Skill")
    FText Description;
};

USTRUCT(BlueprintType)
struct AETHERION_API FAetherionItemRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Item")
    FText DisplayName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Item")
    FName Category;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Item")
    FName Rarity;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Item")
    FName EquipSlot = TEXT("none");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Inventory")
    bool Stackable = false;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Inventory")
    int32 MaxStack = 1;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Economy")
    int32 BuyPriceGold = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Economy")
    int32 SellPriceGold = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 BonusAttack = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 BonusDefense = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 BonusMaxHp = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 BonusMaxMp = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    float BonusCritChance = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    float BonusMoveSpeedCmPerSec = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Consumable")
    int32 HpRestore = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Consumable")
    int32 MpRestore = 0;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Forge")
    bool Upgradeable = false;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Assets")
    FString VisualAssetKey;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Item")
    FText Description;
};

USTRUCT(BlueprintType)
struct AETHERION_API FAetherionMonsterRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Monster")
    FText DisplayName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Monster")
    FText Title;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Monster")
    bool IsBoss = false;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 Level = 1;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 MaxHp = 100;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 Attack = 12;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Stats")
    int32 Defense = 4;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|AI")
    float MoveSpeedCmPerSec = 350.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|AI")
    float AggroRadiusCm = 1000.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|AI")
    float LeashRadiusCm = 1800.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float AttackRangeCm = 250.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float AttackCooldownSec = 1.6f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Combat")
    float TelegraphDurationSec = 0.45f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    int32 ExpReward = 40;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    int32 GoldMin = 15;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    int32 GoldMax = 30;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Spawn")
    float RespawnSeconds = 18.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|AI")
    FName BehaviorPolicy;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Assets")
    float MeshScale = 1.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Assets")
    FString SkeletalMeshAssetHint;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    TArray<FName> LootDropItemIds;
};

USTRUCT(BlueprintType)
struct AETHERION_API FAetherionQuestRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FText Title;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FName RegionRowName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FName GiverNpcId;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FName ObjectiveType;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FName TargetId;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FText TargetLabel;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    int32 RequiredCount = 1;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    int32 RewardExp = 100;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    int32 RewardGold = 100;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Rewards")
    FName RewardItemRowName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Quest")
    FText Description;
};

USTRUCT(BlueprintType)
struct AETHERION_API FAetherionRegionRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    FText DisplayName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    FText ShortName;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    bool SafeZone = false;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    FString LevelRange;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|WorldPartition")
    float BoundsMinXCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|WorldPartition")
    float BoundsMaxXCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|WorldPartition")
    float BoundsMinYCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|WorldPartition")
    float BoundsMaxYCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    float WaypointXCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    float WaypointYCm = 0.f;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Atmosphere")
    FName DefaultWeather;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|Atmosphere")
    TArray<FName> WeatherPool;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Aetherion|World")
    FText Description;
};
