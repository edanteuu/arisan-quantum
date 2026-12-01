// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ArisanQuantum
/// @notice Arisan (rotating savings circle) on the QoreChain Diana testnet.
///         Members join a group, every member contributes the same amount of
///         test QOR each round, and the pot is credited to the next member in
///         deterministic join order (member 1 in round 1, member 2 in round 2,
///         and so on). There is no randomness: the payout order is fixed at
///         join time and visible to everyone before the first contribution.
/// @dev    Payouts use the pull pattern: a completed round credits the
///         recipient, who then calls withdraw(). All state updates happen
///         before any external call (checks-effects-interactions) and value
///         moving functions are non-reentrant.
contract ArisanQuantum {
    struct Group {
        address creator;
        uint256 contribution; // test QOR (wei) every member pays per round
        uint8 maxMembers;
        uint8 memberCount;
        uint8 round; // current round, 0-based; equals memberCount when finished
        uint8 paidThisRound;
        bool started;
        bool finished;
    }

    uint256 public groupCount;
    mapping(uint256 => Group) public groups;
    mapping(uint256 => address[]) internal _members;
    mapping(uint256 => mapping(address => bool)) public isMember;
    /// @notice groupId => member => round index + 1 of their last contribution (0 = never).
    mapping(uint256 => mapping(address => uint256)) public contributedRound;
    /// @notice Credited pots waiting to be withdrawn.
    mapping(address => uint256) public pendingWithdrawal;

    bool internal _locked;

    event GroupCreated(uint256 indexed groupId, address indexed creator, uint256 contribution, uint8 maxMembers);
    event MemberJoined(uint256 indexed groupId, address indexed member, uint8 memberIndex);
    event GroupStarted(uint256 indexed groupId, uint8 memberCount);
    event Contribution(uint256 indexed groupId, uint8 indexed round, address indexed member, uint256 amount);
    event PayoutCredited(uint256 indexed groupId, uint8 indexed round, address indexed recipient, uint256 amount);
    event Withdrawn(address indexed member, uint256 amount);

    error InvalidGroup();
    error InvalidParameters();
    error AlreadyMember();
    error GroupFull();
    error GroupNotStarted();
    error GroupFinished();
    error NotMember();
    error WrongAmount();
    error AlreadyContributed();
    error NothingToWithdraw();
    error TransferFailed();
    error Reentrant();

    modifier nonReentrant() {
        if (_locked) revert Reentrant();
        _locked = true;
        _;
        _locked = false;
    }

    /// @notice Create a group. The creator is member 1 and receives the first pot.
    /// @param contribution Test QOR (wei) each member pays every round.
    /// @param maxMembers Group size, 2..20. Rounds equal the final member count.
    function createGroup(uint256 contribution, uint8 maxMembers) external returns (uint256 groupId) {
        if (contribution == 0 || maxMembers < 2 || maxMembers > 20) revert InvalidParameters();
        groupId = groupCount++;
        Group storage g = groups[groupId];
        g.creator = msg.sender;
        g.contribution = contribution;
        g.maxMembers = maxMembers;
        g.memberCount = 1;
        _members[groupId].push(msg.sender);
        isMember[groupId][msg.sender] = true;
        emit GroupCreated(groupId, msg.sender, contribution, maxMembers);
        emit MemberJoined(groupId, msg.sender, 0);
    }

    /// @notice Join an open group. The group starts when it fills up.
    function joinGroup(uint256 groupId) external {
        Group storage g = _group(groupId);
        if (g.started) revert GroupFull();
        if (isMember[groupId][msg.sender]) revert AlreadyMember();
        if (g.memberCount >= g.maxMembers) revert GroupFull();
        isMember[groupId][msg.sender] = true;
        _members[groupId].push(msg.sender);
        uint8 index = g.memberCount;
        g.memberCount = index + 1;
        emit MemberJoined(groupId, msg.sender, index);
        if (g.memberCount == g.maxMembers) {
            g.started = true;
            emit GroupStarted(groupId, g.memberCount);
        }
    }

    /// @notice Pay this round's contribution. The last contribution of a round
    ///         credits the whole pot to that round's recipient.
    function contribute(uint256 groupId) external payable nonReentrant {
        Group storage g = _group(groupId);
        if (g.finished) revert GroupFinished();
        if (!g.started) revert GroupNotStarted();
        if (!isMember[groupId][msg.sender]) revert NotMember();
        if (msg.value != g.contribution) revert WrongAmount();
        if (contributedRound[groupId][msg.sender] == uint256(g.round) + 1) revert AlreadyContributed();

        // Effects first.
        contributedRound[groupId][msg.sender] = uint256(g.round) + 1;
        g.paidThisRound += 1;
        emit Contribution(groupId, g.round, msg.sender, msg.value);

        if (g.paidThisRound == g.memberCount) {
            uint8 round = g.round;
            address recipient = _members[groupId][round];
            uint256 pot = g.contribution * g.memberCount;
            g.paidThisRound = 0;
            g.round = round + 1;
            if (g.round == g.memberCount) g.finished = true;
            pendingWithdrawal[recipient] += pot;
            emit PayoutCredited(groupId, round, recipient, pot);
        }
    }

    /// @notice Withdraw pots credited to you.
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawal[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pendingWithdrawal[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    /// @notice Members in payout order (join order).
    function getMembers(uint256 groupId) external view returns (address[] memory) {
        _group(groupId);
        return _members[groupId];
    }

    /// @notice Who receives the current round's pot.
    function nextRecipient(uint256 groupId) external view returns (address) {
        Group storage g = _group(groupId);
        if (!g.started || g.finished) return address(0);
        return _members[groupId][g.round];
    }

    /// @notice Whether a member has paid the current round.
    function hasContributed(uint256 groupId, address member) external view returns (bool) {
        Group storage g = _group(groupId);
        return contributedRound[groupId][member] == uint256(g.round) + 1;
    }

    function _group(uint256 groupId) internal view returns (Group storage g) {
        if (groupId >= groupCount) revert InvalidGroup();
        g = groups[groupId];
    }
}
