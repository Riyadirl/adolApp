// ChatHistoryScreen.js
import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../scr/config';

const ChatHistoryScreen = ({ route }) => {
    const [chatHistory, setChatHistory] = useState(route?.params?.chatHistory || []);

    useEffect(() => {
        if (route?.params?.chatHistory) return;
        (async () => {
            try {
                const token = await AsyncStorage.getItem('access_token');
                const res = await fetch(`${BASE_URL}/api/chatbot/history/`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    setChatHistory((data.data.messages || []).map((m) => ({
                        sender: m.sender === 'user' ? 'You' : 'AdoSupport',
                        text: m.content,
                    })));
                }
            } catch (e) { /* show empty state offline */ }
        })();
    }, []);

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Chat History</Text>
            <FlatList
                data={chatHistory}
                ListEmptyComponent={<Text style={{ textAlign: 'center', color: '#777', marginTop: 20 }}>No chat history yet.</Text>}
                keyExtractor={(_, index) => index.toString()}
                renderItem={({ item }) => (
                    <View style={styles.messageContainer}>
                        <Text style={styles.messageText}>{item.sender}: {item.text}</Text>
                    </View>
                )}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
        backgroundColor: '#f8f9fa',
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: 20,
    },
    messageContainer: {
        padding: 10,
        backgroundColor: '#E5E5EA',
        marginBottom: 10,
        borderRadius: 10,
    },
    messageText: {
        fontSize: 16,
        color: '#333',
    },
});

export default ChatHistoryScreen;
